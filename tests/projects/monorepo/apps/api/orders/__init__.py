def order_view(order_id, paid):
    return {"id": order_id, "status": "paid" if paid else "open"}
