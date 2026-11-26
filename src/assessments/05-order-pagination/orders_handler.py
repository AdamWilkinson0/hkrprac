import logging

from orders_repo import OrdersRepository

logger = logging.getLogger(__name__)

DEFAULT_PAGE_SIZE = 20


def list_orders(repo: OrdersRepository, customer_id: int, params: dict) -> dict:
    """GET /customers/<customer_id>/orders?page=&page_size=&status=&sort="""
    try:
        page = int(params.get("page", 1))
        page_size = int(params.get("page_size", DEFAULT_PAGE_SIZE))
        status = params.get("status")
        sort = params.get("sort", "created_at")

        orders = repo.get_orders_page(customer_id, page, page_size, status, sort)
        for order in orders:
            order["items"] = repo.get_items(order["id"])

        total = repo.count_orders(customer_id)
        total_pages = total // page_size
        return {
            "orders": orders,
            "page": page,
            "page_size": page_size,
            "total": total,
            "total_pages": total_pages,
            "has_next": page < total_pages,
        }
    except Exception:
        logger.error("failed to list orders")
        return {"orders": []}
