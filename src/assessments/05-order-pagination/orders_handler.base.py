from orders_repo import OrdersRepository


def list_orders(repo: OrdersRepository, customer_id: int) -> dict:
    orders = repo.get_orders_for_customer(customer_id)
    for order in orders:
        order["items"] = repo.get_items(order["id"])
    return {"orders": orders}
