package catalog

import (
	"context"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

// An optional provider failure must leave the TMDB result usable.
func (s *Service) addOMDB(ctx context.Context, hit *Hit) {
	id := hit.ProviderIDs["imdb"]
	if s.cfg.OMDBKey == "" || id == "" {
		return
	}
	ctx, cancel := context.WithTimeout(ctx, 1500*time.Millisecond)
	defer cancel()
	query := url.Values{"i": {id}, "apikey": {s.cfg.OMDBKey}}
	req, err := s.newRequest(ctx, http.MethodGet, "https://www.omdbapi.com/?"+query.Encode(), nil)
	if err != nil {
		return
	}
	var item struct {
		IMDBID, Rated, Awards string
		Ratings               []struct{ Source, Value string }
	}
	if s.doJSON(req, &item) != nil || item.IMDBID != id {
		return
	}
	if item.Rated != "N/A" {
		hit.Certification = item.Rated
	}
	if item.Awards != "N/A" {
		hit.Awards = item.Awards
	}
	for _, r := range item.Ratings {
		source, score := externalRating(r.Source, r.Value)
		if source != "" {
			hit.Ratings = append(hit.Ratings, Rating{Source: source, Rating: score})
		}
	}
}

func externalRating(source, value string) (string, float64) {
	var suffix string
	var scale float64
	switch source {
	case "Internet Movie Database":
		source, suffix, scale = "IMDb", "/10", 1
	case "Rotten Tomatoes":
		suffix, scale = "%", 10
	case "Metacritic":
		suffix, scale = "/100", 10
	default:
		return "", 0
	}
	raw, ok := strings.CutSuffix(value, suffix)
	if !ok {
		return "", 0
	}
	score, err := strconv.ParseFloat(raw, 64)
	if err != nil || !(score >= 0 && score <= 10*scale) {
		return "", 0
	}
	return source, score / scale
}
