import sqlite3


class OrdersRepository:
    def __init__(self, conn: sqlite3.Connection):
        self.conn = conn
        self.conn.row_factory = sqlite3.Row

    def get_orders_for_customer(self, customer_id: int) -> list[dict]:
        cur = self.conn.execute(
            "SELECT id, customer_id, status, total_cents, created_at "
            "FROM orders WHERE customer_id = ? ORDER BY created_at DESC",
            (customer_id,),
        )
        return [dict(row) for row in cur.fetchall()]

    def get_items(self, order_id: int) -> list[dict]:
        cur = self.conn.execute(
            "SELECT sku, quantity, price_cents FROM order_items WHERE order_id = ?",
            (order_id,),
        )
        return [dict(row) for row in cur.fetchall()]
