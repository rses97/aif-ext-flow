import unittest

from orders import order_view


class OrderViewTest(unittest.TestCase):
    def test_shows_the_status_of_an_order(self):
        self.assertEqual(order_view(7, True), {"id": 7, "status": "paid"})


if __name__ == "__main__":
    unittest.main()
