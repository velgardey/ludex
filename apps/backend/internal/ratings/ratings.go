// Package ratings validates user ratings across logging, reviews and imports.
package ratings

import "math"

// Valid accepts scores from 0.5 through 10, in half-point increments.
func Valid(score float64) bool {
	return score >= 0.5 && score <= 10 && math.Trunc(score*2) == score*2
}
