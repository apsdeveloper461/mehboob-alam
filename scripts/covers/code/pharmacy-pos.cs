    private const decimal TaxRate = 0.17m;

    public Order CreateOrder(int userId, List<OrderItem> cartItems, decimal discount = 0)
    {
        if (cartItems == null || cartItems.Count == 0)
        {
            throw new InvalidOperationException("Cart is empty. Cannot create order.");
        }

        using var dbContext = dbContextFactory.CreateDbContext();

        using var transaction = dbContext.Database.BeginTransaction();

        var subtotal = cartItems.Sum(item => item.SubTotal);
        var tax = subtotal * TaxRate;
        var finalTotal = subtotal + tax - discount;

        var order = new Order
        {
            OrderDate = DateTime.Now,
            UserId = userId,
            SubTotal = subtotal,
            Discount = discount,
