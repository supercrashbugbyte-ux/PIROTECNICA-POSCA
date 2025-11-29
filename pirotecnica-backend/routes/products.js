// routes/products.js
const express = require('express');
const router = express.Router();
const Product = require('../models/Product');
const { protect, restrictTo } = require('../middleware/auth');
const multer = require('multer');
const path = require('path');

// Configurazione Multer per il caricamento delle immagini
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + path.extname(file.originalname));
  }
});
const upload = multer({ storage });

// Ottieni tutti i prodotti
router.get('/', async (req, res) => {
  try {
    const products = await Product.find().populate('seller');
    res.json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Crea un prodotto (solo admin o venditore)
router.post('/', protect, restrictTo('admin', 'venditore'), upload.single('image'), async (req, res) => {
  try {
    const { name, description, price, category } = req.body;
    const product = new Product({
      name,
      description,
      price,
      category,
      image: req.file ? req.file.filename : null,
      seller: req.user.id
    });
    await product.save();
    res.status(201).json(product);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Aggiorna un prodotto (solo admin o venditore proprietario)
router.put('/:id', protect, restrictTo('admin', 'venditore'), upload.single('image'), async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Prodotto non trovato' });
    }
    if (req.user.role !== 'admin' && product.seller.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Non autorizzato' });
    }
    const { name, description, price, category } = req.body;
    product.name = name || product.name;
    product.description = description || product.description;
    product.price = price || product.price;
    product.category = category || product.category;
    if (req.file) {
      product.image = req.file.filename;
    }
    await product.save();
    res.json(product);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Elimina un prodotto (solo admin o venditore proprietario)
router.delete('/:id', protect, restrictTo('admin', 'venditore'), async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Prodotto non trovato' });
    }
    if (req.user.role !== 'admin' && product.seller.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Non autorizzato' });
    }
    await product.remove();
    res.json({ message: 'Prodotto eliminato' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
