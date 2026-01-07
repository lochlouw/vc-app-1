using bookshop from '../db/schema';

service CatalogService {
  entity Books as projection on bookshop.Books;
  entity Orders as projection on bookshop.Orders;
  entity Authors as projection on bookshop.Authors;

  // Custom actions
  action submitOrder(bookID: UUID, quantity: Integer) returns {
    orderID: UUID;
    total: Decimal;
    message: String;
  };

  function getBooksByAuthor(authorID: UUID) returns array of Books;
  function calculateDiscount(price: Decimal, percentage: Integer) returns Decimal;
}
