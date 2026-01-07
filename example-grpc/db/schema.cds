namespace bookshop;

entity Books {
  key ID     : UUID;
      title  : String(100);
      author : String(100);
      price  : Decimal(10, 2);
      stock  : Integer;
      isbn   : String(20);
}

entity Orders {
  key ID       : UUID;
      bookID   : UUID;
      quantity : Integer;
      total    : Decimal(10, 2);
      status   : String(20);
      orderDate: DateTime;
}

entity Authors {
  key ID        : UUID;
      name      : String(100);
      biography : String(500);
      country   : String(50);
}
