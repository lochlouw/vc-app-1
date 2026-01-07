namespace my.bookshop;

entity Books {
  key ID : Integer;
  title  : String(100);
  author : String(100);
  stock  : Integer;
  price  : Decimal(10, 2);
}

entity Orders {
  key ID : Integer;
  book     : Association to Books;
  quantity : Integer;
  total    : Decimal(10, 2);
}
