"""Verifica orientação e unidade dos campos de movimento usados pelo shader."""
import unittest

import numpy as np
from PIL import Image, ImageFilter

from build_walk_assets import confidence, optical_flow


class FlowTests(unittest.TestCase):
    def setUp(self):
        pixels = np.random.default_rng(7).integers(0, 256, (128, 256), dtype=np.uint8)
        self.first = Image.fromarray(pixels).filter(ImageFilter.GaussianBlur(1))

    def test_identical_frames_do_not_move(self):
        flow = optical_flow(self.first, self.first)
        self.assertLess(float(np.abs(flow).max()), 1e-5)

    def test_translation_uses_normalized_uv_and_both_directions(self):
        second = Image.fromarray(np.roll(np.asarray(self.first), (3, 6), axis=(0, 1)))
        forward = optical_flow(self.first, second)
        backward = optical_flow(second, self.first)
        measured = np.median(forward[16:-16, 16:-16], axis=(0, 1))
        np.testing.assert_allclose(measured, [6 / 256, 3 / 128], atol=0.003)
        reverse = np.median(backward[16:-16, 16:-16], axis=(0, 1))
        np.testing.assert_allclose(reverse, [-6 / 256, -3 / 128], atol=0.003)
        certainty = confidence(forward, backward, self.first, second)
        self.assertGreater(float(np.median(certainty[16:-16, 16:-16])), 0.8)


if __name__ == '__main__':
    unittest.main()
