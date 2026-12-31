import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1] / "src"))

from cart import cart_total


class CartTotalTest(unittest.TestCase):
    def test_adds_the_price_of_each_line(self):
        self.assertEqual(cart_total([(5, 2), (3, 1)]), 13)


if __name__ == "__main__":
    unittest.main()
