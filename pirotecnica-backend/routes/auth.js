const express = require('express');
const router = express.Router();
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const { sendRegistrationEmail } = require('../utils/nodemailer');
const { generateToken } = require('../utils/jwt');
const bcrypt = require('bcryptjs');

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, license } = req.body;

    // Controllo email esistente
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'Email già registrata' });
    }

    // Blocca tentativo di registrare admin
    if (req.body.role === 'admin') {
      return res.status(403).json({ message: 'Non puoi registrarti come admin' });
    }

    // Determina ruolo in base alla licenza
    let role = 'acquirente';
    let licenseCode = license ? license.trim().toUpperCase() : '';

    if (licenseCode) {
      const validLicenses = [
        'LIC-2025-XYZ',
        'VEN-001-ABC',
        'POSCA-2025-VEND'
        // Aggiungi qui le tue licenze valide
      ];

      if (validLicenses.includes(licenseCode)) {
        role = 'venditore';
      } else {
        return res.status(400).json({ message: 'Licenza non valida. Contatta l’amministratore.' });
      }
    }

    // Crea utente
    const user = new User({
      name,
      email,
      password, // bcrypt lo hash in pre-save
      role,
      license: licenseCode || null
    });

    await user.save();

    // Invia notifica all'admin
    try {
      await sendRegistrationEmail(user);
    } catch (emailError) {
      console.error('Errore invio email:', emailError);
      // Non bloccare la registrazione per errore email
    }

    const token = generateToken(user);

    res.status(201).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      token
    });

  } catch (error) {
    console.error('Errore registrazione:', error);
    res.status(500).json({ message: 'Errore del server' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({ message: 'Credenziali non valide' });
    }

    const token = generateToken(user);

    res.json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      token
    });
  } catch (error) {
    res.status(500).json({ message: 'Errore del server' });
  }
});

// GET /api/auth/me
router.get('/me', protect, async (req, res) => {
  res.json(req.user);
});

module.exports = router;

// routes/auth.js
const crypto = require('crypto');
const { sendResetPasswordEmail } = require('../utils/nodemailer');

// POST /api/auth/forgot-password
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });

    if (!user) {
      return res.status(200).json({ message: 'Se l\'email è registrata, riceverai un link di reset.' });
      // Non dire se esiste o no → sicurezza
    }

    // Genera token
    const token = crypto.randomBytes(32).toString('hex');
    user.resetToken = token;
    user.resetTokenExpiry = Date.now() + 3600000; // 1 ora
    await user.save();

    // Link reset (usa il tuo dominio o localhost per test)
    const resetLink = `${process.env.CLIENT_URL || 'http://127.0.0.1:5500'}/auth.html?reset=${token}`;

    await sendResetPasswordEmail(user, resetLink);

    res.json({ message: 'Link di reset inviato alla tua email.' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Errore del server' });
  }
});

// POST /api/auth/reset-password/:token
router.post('/reset-password/:token', async (req, res) => {
  try {
    const { password } = req.body;
    const user = await User.findOne({
      resetToken: req.params.token,
      resetTokenExpiry: { $gt: Date.now() }
    });

    if (!user) {
      return res.status(400).json({ message: 'Token non valido o scaduto.' });
    }

    // Aggiorna password
    user.password = password; // pre-save hash
    user.resetToken = null;
    user.resetTokenExpiry = null;
    await user.save();

    res.json({ message: 'Password aggiornata con successo!' });
  } catch (error) {
    res.status(500).json({ message: 'Errore del server' });
  }
});
