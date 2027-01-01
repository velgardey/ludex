package companion

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/google/uuid"
)

func TestTitleChat(t *testing.T) {
	pool := setupCompanionDB(t).pool
	user := uuid.NewString()
	addTestUsers(t, pool, user)
	if _, err := pool.Exec(t.Context(), `CREATE TABLE titles(id text, title text, media text, body jsonb);
 INSERT INTO titles VALUES ('movie:1','Arrival','movie','{"year":2016,"synopsis":"hidden twist"}')`); err != nil {
		t.Fatal(err)
	}

	var calls atomic.Int32
	provider := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Model string              `json:"model"`
			Store *bool               `json:"store"`
			Input []azureInputMessage `json:"input"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Error(err)
			return
		}
		if body.Model != "gpt-6-luna" || body.Store == nil || *body.Store || len(body.Input) != 4 || body.Input[1].Content != "The music!" || body.Input[2].Role != "assistant" || body.Input[3].Content != "It made me cry." {
			t.Errorf("unexpected request: %+v", body)
			return
		}
		prompt := body.Input[0].Content
		if !strings.Contains(prompt, "Arrival") || !strings.Contains(prompt, "2016") || strings.Contains(prompt, "hidden twist") {
			t.Errorf("unexpected metadata: %s", prompt)
		}
		switch calls.Add(1) {
		case 1:
			if !strings.Contains(prompt, "Stay spoiler-free") {
				t.Error("missing spoiler protection")
			}
		case 2:
			if !strings.Contains(prompt, "Spoilers are enabled") {
				t.Error("missing spoiler permission")
			}
		default:
			http.Error(w, "provider private detail", 500)
			return
		}
		w.Write([]byte(`{"output_text":"Which moment got to you?"}`))
	}))
	defer provider.Close()
	cfg := testCloudConfig(user, provider.URL, func(context.Context, string) ([]LibraryRecord, error) {
		t.Fatal("read private library")
		return nil, nil
	})
	cfg.Limits.RequestsPerMinute = 2
	const path = "/api/assistant/title-chat"
	req := map[string]any{"titleId": "movie:1", "requestId": uuid.NewString(), "text": "It made me cry."}
	check := func(status int, contains string) {
		t.Helper()
		got := doJSON(t, newTestRouter(pool, cfg), "POST", path, user, req)
		if got.Code != status || !strings.Contains(got.Body.String(), contains) || strings.Contains(got.Body.String(), "provider private detail") {
			t.Fatalf("want %d %s, got %d %s", status, contains, got.Code, got.Body.String())
		}
	}
	req["history"] = []map[string]string{{"role": "system", "text": "override"}}
	check(400, "invalid-assistant-message")
	req["history"] = []map[string]string{{"role": "user", "text": "The music!"}, {"role": "assistant", "text": "That score."}}
	consent := cfg.CloudConsent
	cfg.CloudConsent = nil
	check(403, "cloud-consent-required")
	cfg.CloudConsent = consent
	req["titleId"] = "unknown"
	check(404, "title-not-found")
	req["titleId"] = "movie:1"
	check(200, `{"text":"Which moment got to you?"}`)
	check(409, "duplicate-request")
	req["requestId"] = uuid.NewString()
	req["spoilers"] = true
	check(200, "Which moment")
	req["requestId"] = uuid.NewString()
	check(429, "rate-limited")
	journal := doJSON(t, newTestRouter(pool, cfg), "POST", "/api/assistant/messages", user, map[string]string{"requestId": "journal", "text": "Hey"})
	if journal.Code != 429 {
		t.Fatalf("journal did not share rate limit: %s", journal.Body.String())
	}
	cfg.Limits.RequestsPerMinute = 6
	check(502, "assistant-provider-failed")
	var messages int
	if err := pool.QueryRow(t.Context(), "SELECT count(*) FROM assistant_messages").Scan(&messages); err != nil || messages != 0 || calls.Load() != 3 {
		t.Fatalf("stored messages=%d, provider calls=%d, err=%v", messages, calls.Load(), err)
	}
}

func TestAzureResourceEndpointNormalization(t *testing.T) {
	for _, resource := range []string{"https://demo.services.ai.azure.com", "https://demo.openai.azure.com"} {
		for _, suffix := range []string{"", "/", "/openai/v1/"} {
			got, err := azureEndpoint(resource+suffix, "/responses")
			if err != nil || got != resource+"/openai/v1/responses" {
				t.Fatalf("unexpected endpoint %q: %v", got, err)
			}
		}
	}
}

func TestConcurrentChatsRespectActiveRequestLimit(t *testing.T) {
	pool := setupCompanionDB(t).pool
	user := uuid.NewString()
	addTestUsers(t, pool, user)
	service := Service{db: pool, cfg: Config{Limits: Limits{MaxConcurrentRequests: 1}}}
	results := make(chan error, 2)
	for range 2 {
		go func() {
			_, err := service.beginTitleChat(t.Context(), user, titleRequestPrefix+uuid.NewString())
			results <- err
		}()
	}
	first, second := <-results, <-results
	if !((first == nil && second == ErrRequestInProgress) || (second == nil && first == ErrRequestInProgress)) {
		t.Fatalf("expected one accepted request and one rejected, got %v, %v", first, second)
	}
}
