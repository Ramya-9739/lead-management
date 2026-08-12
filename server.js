const express  = require('express');
const mongoose = require('mongoose');
const bcrypt   = require('bcryptjs');
const cors     = require('cors');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('../')); // serve HTML files from parent folder

// ─────────────────────────────────────────────
//  CONNECT TO MONGODB ATLAS
// ─────────────────────────────────────────────
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB Connected'))
  .catch(err => console.error('❌ MongoDB Error:', err.message));

// ─────────────────────────────────────────────
//  SCHEMAS & MODELS
// ─────────────────────────────────────────────

// USER
const userSchema = new mongoose.Schema({
  name:     { type: String, required: true },
  email:    { type: String, required: true, unique: true },
  phone:    { type: String },
  password: { type: String, required: true },
  role:     { type: String, enum: ['Admin', 'User'], default: 'User' },
  since:    { type: String, default: () => new Date().toLocaleDateString() }
});
const User = mongoose.model('User', userSchema);

// PRODUCT
const productSchema = new mongoose.Schema({
  name:  { type: String, required: true, unique: true },
  since: { type: String, default: () => new Date().toLocaleDateString() }
});
const Product = mongoose.model('Product', productSchema);

// SOURCE
const sourceSchema = new mongoose.Schema({
  name:    { type: String, required: true },
  product: { type: String, required: true },
  fields:  [{ csvCol: String, canonical: String }],
  since:   { type: String, default: () => new Date().toLocaleDateString() }
});
const Source = mongoose.model('Source', sourceSchema);

// CANONICAL FIELD
const canonicalSchema = new mongoose.Schema({
  name:  { type: String, required: true, unique: true },
  type:  { type: String, required: true },
  since: { type: String, default: () => new Date().toLocaleDateString() }
});
const Canonical = mongoose.model('Canonical', canonicalSchema);

// ─────────────────────────────────────────────
//  AUTH ROUTES
// ─────────────────────────────────────────────

// LOGIN
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    console.log('Login attempt:', email);

    // Hardcoded admin check
    if (email === 'admin' && password === 'admin123') {
      console.log('Admin login success');
      return res.json({ success: true, role: 'Admin', name: 'Administrator' });
    }

    // Check by email OR name
    const emailLower = email.trim().toLowerCase();
    const user = await User.findOne({
      $or: [
        { email: emailLower },
        { name: { $regex: new RegExp('^' + email.trim() + '$', 'i') } }
      ]
    });
    console.log('Login lookup:', emailLower, '→', user ? user.name : 'NOT FOUND');
    if (!user) return res.status(401).json({ success: false, message: 'User not found. Check email.' });

    const isMatch = await bcrypt.compare(password, user.password);
    console.log('Password match:', isMatch);
    if (!isMatch) return res.status(401).json({ success: false, message: 'Wrong password!' });

    res.json({ success: true, role: user.role, name: user.name });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─────────────────────────────────────────────
//  USER ROUTES
// ─────────────────────────────────────────────

// GET all users
app.get('/api/users', async (req, res) => {
  try {
    const users = await User.find({}, '-password'); // don't send passwords
    res.json(users);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// CREATE user
app.post('/api/users', async (req, res) => {
  try {
    const { name, email, phone, password, role } = req.body;
    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email: email.trim().toLowerCase(), phone, password: hashed, role });
    res.json({ success: true, user: { ...user.toObject(), password: undefined } });
  } catch (err) {
    if (err.code === 11000) return res.status(400).json({ message: 'Email already exists' });
    res.status(500).json({ message: err.message });
  }
});

// DELETE user
app.delete('/api/users/:id', async (req, res) => {
  try {
    await User.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// ─────────────────────────────────────────────
//  PRODUCT ROUTES
// ─────────────────────────────────────────────

// GET all products
app.get('/api/products', async (req, res) => {
  try {
    const products = await Product.find();
    res.json(products);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// CREATE product
app.post('/api/products', async (req, res) => {
  try {
    const product = await Product.create({ name: req.body.name });
    res.json({ success: true, product });
  } catch (err) {
    if (err.code === 11000) return res.status(400).json({ message: 'Product already exists' });
    res.status(500).json({ message: err.message });
  }
});

// UPDATE product
app.put('/api/products/:id', async (req, res) => {
  try {
    const product = await Product.findByIdAndUpdate(req.params.id, { name: req.body.name }, { new: true });
    res.json({ success: true, product });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// DELETE product
app.delete('/api/products/:id', async (req, res) => {
  try {
    await Product.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// ─────────────────────────────────────────────
//  SOURCE ROUTES
// ─────────────────────────────────────────────

// GET all sources
app.get('/api/sources', async (req, res) => {
  try {
    const sources = await Source.find();
    res.json(sources);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// CREATE source
app.post('/api/sources', async (req, res) => {
  try {
    const { name, product, fields } = req.body;
    const source = await Source.create({ name, product, fields });
    res.json({ success: true, source });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// UPDATE source
app.put('/api/sources/:id', async (req, res) => {
  try {
    const source = await Source.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json({ success: true, source });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// DELETE source
app.delete('/api/sources/:id', async (req, res) => {
  try {
    await Source.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// ─────────────────────────────────────────────
//  CANONICAL FIELD ROUTES
// ─────────────────────────────────────────────

// GET all canonical fields
app.get('/api/canonical', async (req, res) => {
  try {
    const fields = await Canonical.find();
    res.json(fields);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// CREATE canonical field
app.post('/api/canonical', async (req, res) => {
  try {
    const field = await Canonical.create({ name: req.body.name, type: req.body.type });
    res.json({ success: true, field });
  } catch (err) {
    if (err.code === 11000) return res.status(400).json({ message: 'Field already exists' });
    res.status(500).json({ message: err.message });
  }
});

// DELETE canonical field
app.delete('/api/canonical/:id', async (req, res) => {
  try {
    await Canonical.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// ─────────────────────────────────────────────
//  LEAD ROUTES
// ─────────────────────────────────────────────

// Lead Schema
const leadSchema = new mongoose.Schema({
  product:  { type: String, required: true },
  source:   { type: String, required: true },
  sourceId: { type: String },
  fields:   [String],
  data:     { type: Object },
  since:    { type: String, default: () => new Date().toLocaleDateString() }
});
const Lead = mongoose.model('Lead', leadSchema);

// GET all leads
app.get('/api/leads', async (req, res) => {
  try {
    const leads = await Lead.find().sort({ _id: -1 });
    res.json(leads);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// GET leads by product + source
app.get('/api/leads/filter', async (req, res) => {
  try {
    const { product, sourceId } = req.query;
    const query = {};
    if (product)  query.product  = product;
    if (sourceId) query.sourceId = sourceId;
    const leads = await Lead.find(query).sort({ _id: -1 });
    res.json(leads);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// POST upload leads (bulk) - only save unique leads
app.post('/api/leads', async (req, res) => {
  try {
    const { product, source, sourceId, fields, rows } = req.body;
    if (!product || !source || !rows || rows.length === 0) {
      return res.status(400).json({ success: false, message: 'Missing required fields' });
    }
    const since = new Date().toLocaleDateString();

    // Get all existing leads to check duplicates
    const existingLeads = await Lead.find({});

    // Helper to get phone and email from a data row
    function getKey(data) {
      const phone = (data['phone'] || data['phone number'] || data['phoneno'] || 
                     data['phone_number'] || data['Phone'] || data['Phone Number'] || '').toString().trim();
      const email = (data['email'] || data['email address'] || data['emailid'] || 
                     data['Email'] || data['Email Address'] || '').toString().trim().toLowerCase();
      return { phone, email };
    }

    // Build a set of existing keys
    const existingKeys = new Set();
    existingLeads.forEach(lead => {
      const { phone, email } = getKey(lead.data || {});
      if (phone) existingKeys.add('phone:' + phone);
      if (email) existingKeys.add('email:' + email);
    });

    // Filter out duplicates from new rows
    const uniqueRows  = [];
    const skippedRows = [];
    const seenInBatch = new Set();

    rows.forEach(row => {
      const { phone, email } = getKey(row);

      // Check against existing DB leads
      const phoneExists = phone && existingKeys.has('phone:' + phone);
      const emailExists = email && existingKeys.has('email:' + email);

      // Check against other rows in same batch
      const phoneInBatch = phone && seenInBatch.has('phone:' + phone);
      const emailInBatch = email && seenInBatch.has('email:' + email);

      if (phoneExists || emailExists || phoneInBatch || emailInBatch) {
        skippedRows.push(row);
      } else {
        uniqueRows.push(row);
        if (phone) seenInBatch.add('phone:' + phone);
        if (email) seenInBatch.add('email:' + email);
      }
    });

    // Save only unique rows
    let saved = [];
    if (uniqueRows.length > 0) {
      const docs = uniqueRows.map(row => ({ product, source, sourceId, fields, data: row, since }));
      saved = await Lead.insertMany(docs);
    }

    res.json({
      success: true,
      leads: saved,
      count: saved.length,
      skipped: skippedRows.length,
      message: skippedRows.length > 0
        ? `${saved.length} leads saved. ${skippedRows.length} duplicate(s) skipped!`
        : `${saved.length} unique leads saved successfully!`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE all leads for a source
app.delete('/api/leads/:id', async (req, res) => {
  try {
    await Lead.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// ─────────────────────────────────────────────
//  START SERVER
// ─────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
  console.log(`📂 Open your browser: http://localhost:${PORT}/login.html`);
});