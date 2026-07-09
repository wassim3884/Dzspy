const express = require("express");
const cors = require("cors");
const path = require("path");

const productsRoutes = require("./routes/products");
const storesRoutes = require("./routes/stores");
const adsRoutes = require("./routes/ads");
const calculatorRoutes = require("./routes/calculator");
const { startScheduler } = require("./scheduler");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.use("/api/products", productsRoutes);
app.use("/api/stores", storesRoutes);
app.use("/api/ads", adsRoutes);
app.use("/api/calculator", calculatorRoutes);

app.use(express.static(path.join(__dirname, "..", "public")));

app.get("/health", (req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`✅ DZSpy يعمل الآن على: http://localhost:${PORT}`);
  startScheduler();
});
