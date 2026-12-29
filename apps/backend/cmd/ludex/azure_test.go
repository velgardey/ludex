package main

import "testing"

func TestAzureConfig(t *testing.T) {
	t.Setenv("LUDEX_AI_ENABLED", "true")
	for _, name := range []string{"API_KEY", "ENDPOINT", "CHAT_DEPLOYMENT", "EMBEDDING_DEPLOYMENT"} {
		t.Setenv("AZURE_OPENAI_"+name, "legacy-"+name)
		t.Setenv("LUDEX_AZURE_OPENAI_"+name, "")
	}
	check := func(prefix string) {
		t.Helper()
		cfg := azureConfig()
		if !cfg.AzureEnabled || cfg.AzureAPIKey != prefix+"API_KEY" ||
			cfg.AzureEndpoint != prefix+"ENDPOINT" || cfg.AzureDeployment != prefix+"CHAT_DEPLOYMENT" ||
			cfg.EmbeddingDeployment != prefix+"EMBEDDING_DEPLOYMENT" {
			t.Errorf("wrong Azure configuration for %s settings", prefix)
		}
	}
	check("legacy-")
	for _, name := range []string{"API_KEY", "ENDPOINT", "CHAT_DEPLOYMENT", "EMBEDDING_DEPLOYMENT"} {
		t.Setenv("LUDEX_AZURE_OPENAI_"+name, "preferred-"+name)
	}
	check("preferred-")
	t.Setenv("LUDEX_AI_ENABLED", "false")
	if cfg := azureConfig(); cfg.AzureEnabled || cfg.AzureAPIKey != "" {
		t.Error("disabled AI should not use either key")
	}
}
