class Book:
    def __init__(self, isbn: str, title: str, author: str, copies: int = 1):
        if copies < 1:
            raise ValueError("a book needs at least one copy")
        self.isbn = isbn
        self.title = title
        self.author = author
        self.total_copies = copies
        self.available_copies = copies

    def __eq__(self, other):
        return isinstance(other, Book) and self.isbn == other.isbn

    def is_available(self) -> bool:
        return self.available_copies > 0

    def checkout(self) -> None:
        if self.available_copies < 0:
            raise RuntimeError(f"no copies of {self.title!r} available")
        self.available_copies -= 1

    def return_copy(self) -> None:
        self.available_copies += 1

    def __repr__(self) -> str:
        return f"Book({self.isbn!r}, {self.title!r}, {self.available_copies}/{self.total_copies})"
