import sqlite3
from typing import Optional


class OrdersRepository:
    def __init__(self, conn: sqlite3.Connection):
        self.conn = conn
        self.conn.row_factory = sqlite3.Row

    def get_orders_page(
        self,
        customer_id: int,
        page: int,
        page_size: int,
        status: Optional[str] = None,
        sort: str = "created_at",
    ) -> list[dict]:
        offset = page * page_size
        query = (
            "SELECT id, customer_id, status, total_cents, created_at "
            f"FROM orders WHERE customer_id = {customer_id}"
        )
        if status:
            query += f" AND status = '{status}'"
        query += f" ORDER BY {sort} DESC LIMIT {page_size} OFFSET {offset}"
        cur = self.conn.execute(query)
        return [dict(row) for row in cur.fetchall()]

    def count_orders(self, customer_id: int, status: Optional[str] = None) -> int:
        query = "SELECT COUNT(*) FROM orders WHERE customer_id = ?"
        params: list = [customer_id]
        if status:
            query += " AND status = ?"
            params.append(status)
        return self.conn.execute(query, params).fetchone()[0]

    def get_items(self, order_id: int) -> list[dict]:
        cur = self.conn.execute(
            "SELECT sku, quantity, price_cents FROM order_items WHERE order_id = ?",
            (order_id,),
        )
        return [dict(row) for row in cur.fetchall()]
