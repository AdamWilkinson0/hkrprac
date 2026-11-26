import logging

from lru_cache import LRUCache

logger = logging.getLogger(__name__)


class ProductService:
    """Read-through cache in front of the products database.

    One ProductService is created per tenant (store). The service runs inside
    a multi-threaded web server, and is deployed as 6 identical instances
    behind a load balancer.
    """

    def __init__(self, db, cache=LRUCache(capacity=1000)):
        self.db = db
        self.cache = cache

    def get_product(self, product_id):
        cached = self.cache.get(product_id)
        if cached is not None:
            return cached

        product = self.db.fetch_product(product_id)
        if product is not None:
            self.cache.put(product_id, product)
        return product

    def get_products(self, product_ids):
        return [self.get_product(pid) for pid in product_ids]

    def get_price_with_discount(self, product_id, discount_pct):
        product = self.get_product(product_id)
        if product is None:
            raise KeyError(product_id)
        product["price"] = round(product["price"] * (1 - discount_pct / 100), 2)
        return product

    def update_price(self, product_id, new_price):
        if new_price < 0:
            raise ValueError("price must be non-negative")
        self.db.update_product(product_id, {"price": new_price})
        logger.info("updated price for %s to %s", product_id, new_price)

    def delete_product(self, product_id):
        self.db.delete_product(product_id)
        self.cache.invalidate(product_id)

    def cache_stats(self):
        return self.cache.stats()
