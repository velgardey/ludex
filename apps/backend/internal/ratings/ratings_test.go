package ratings

import (
	"math"
	"testing"
)

func TestHalfPointSteps(t *testing.T) {
	for i := 1; i <= 20; i++ {
		if !Valid(float64(i) / 2) {
			t.Errorf("rejected %v", float64(i)/2)
		}
	}
	for _, n := range []float64{0, -1, 0.25, 1.1, 8.75, 10.5, math.NaN(), math.Inf(1)} {
		if Valid(n) {
			t.Errorf("accepted %v", n)
		}
	}
}
