const cds = require('@sap/cds');

module.exports = class CatalogService extends cds.ApplicationService {
  async init() {
    const { Books, Orders } = this.entities;

    // Handle submitOrder action
    this.on('submitOrder', async (req) => {
      const { bookID, quantity } = req.data;

      // Get book details
      const book = await SELECT.one.from(Books).where({ ID: bookID });

      if (!book) {
        return req.error(404, `Book with ID ${bookID} not found`);
      }

      if (book.stock < quantity) {
        return req.error(400, `Insufficient stock. Available: ${book.stock}`);
      }

      // Calculate total
      const total = book.price * quantity;

      // Create order
      const orderID = cds.utils.uuid();
      await INSERT.into(Orders).entries({
        ID: orderID,
        bookID: bookID,
        quantity: quantity,
        total: total,
        status: 'pending',
        orderDate: new Date().toISOString()
      });

      // Update stock
      await UPDATE(Books, bookID).set({
        stock: book.stock - quantity
      });

      return {
        orderID: orderID,
        total: total,
        message: `Order placed successfully for ${quantity} copy/copies of "${book.title}"`
      };
    });

    // Handle getBooksByAuthor function
    this.on('getBooksByAuthor', async (req) => {
      const { authorID } = req.data;

      const books = await SELECT.from(Books).where({ author: authorID });

      return books;
    });

    // Handle calculateDiscount function
    this.on('calculateDiscount', async (req) => {
      const { price, percentage } = req.data;

      if (percentage < 0 || percentage > 100) {
        return req.error(400, 'Percentage must be between 0 and 100');
      }

      const discount = price * (percentage / 100);
      const finalPrice = price - discount;

      return finalPrice;
    });

    await super.init();
  }
};
