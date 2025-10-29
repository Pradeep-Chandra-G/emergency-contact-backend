// ============================================
// SERVER.JS - Main Express Server
// ============================================
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// MongoDB Connection
const MONGODB_URI = process.env.MONGODB_URI || 'your_mongodb_atlas_connection_string';
const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret_key_change_in_production';

mongoose.connect(MONGODB_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
})
.then(() => console.log('✅ Connected to MongoDB'))
.catch(err => console.error('❌ MongoDB connection error:', err));

// ============================================
// MODELS
// ============================================

// User Schema
const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Emergency Contact Schema
const contactSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  name: {
    type: String,
    required: true
  },
  bloodGroup: {
    type: String,
    required: true
  },
  emergencyContactNumber: {
    type: String,
    required: true
  },
  address: {
    type: String,
    required: true
  },
  allergies: {
    type: String,
    default: ''
  },
  medicalConditions: {
    type: String,
    default: ''
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

const User = mongoose.model('User', userSchema);
const Contact = mongoose.model('Contact', contactSchema);

// ============================================
// MIDDLEWARE - JWT Authentication
// ============================================
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Access token required'
    });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({
        success: false,
        message: 'Invalid or expired token'
      });
    }
    req.user = user;
    next();
  });
};

// ============================================
// ROUTES
// ============================================

// Health Check
app.get('/', (req, res) => {
  res.json({ 
    status: 'OK', 
    message: 'Emergency Contact API is running',
    timestamp: new Date()
  });
});

// ============================================
// 1. SIGNUP
// ============================================
app.post('/signup', async (req, res) => {
  try {
    const { email, password, contact } = req.body;

    // Validate input
    if (!email || !password || !contact) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields'
      });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'User already exists with this email'
      });
    }

    // Create user (password is already hashed from Flutter)
    const newUser = new User({
      email: email.toLowerCase(),
      password: password, // Already hashed
      createdAt: new Date(),
      updatedAt: new Date()
    });

    await newUser.save();

    // Create contact
    const newContact = new Contact({
      userId: newUser._id,
      name: contact.name,
      bloodGroup: contact.bloodGroup,
      emergencyContactNumber: contact.emergencyContactNumber,
      address: contact.address,
      allergies: contact.allergies || '',
      medicalConditions: contact.medicalConditions || '',
      createdAt: new Date(),
      updatedAt: new Date()
    });

    await newContact.save();

    // Generate JWT token
    const token = jwt.sign(
      { userId: newUser._id.toString(), email: newUser.email },
      JWT_SECRET,
      { expiresIn: '30d' }
    );

    res.status(201).json({
      user: {
        id: newUser._id.toString(),
        email: newUser.email,
        createdAt: newUser.createdAt,
        updatedAt: newUser.updatedAt
      },
      contact: {
        name: newContact.name,
        bloodGroup: newContact.bloodGroup,
        emergencyContactNumber: newContact.emergencyContactNumber,
        address: newContact.address,
        allergies: newContact.allergies,
        medicalConditions: newContact.medicalConditions,
        createdAt: newContact.createdAt,
        updatedAt: newContact.updatedAt
      },
      token: token
    });

  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

// ============================================
// 2. LOGIN
// ============================================
app.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validate input
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required'
      });
    }

    // Find user
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    // Verify password (already hashed from Flutter)
    if (user.password !== password) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    // Find contact
    const contact = await Contact.findOne({ userId: user._id });

    // Generate JWT token
    const token = jwt.sign(
      { userId: user._id.toString(), email: user.email },
      JWT_SECRET,
      { expiresIn: '30d' }
    );

    res.json({
      user: {
        id: user._id.toString(),
        email: user.email,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt
      },
      contact: contact ? {
        name: contact.name,
        bloodGroup: contact.bloodGroup,
        emergencyContactNumber: contact.emergencyContactNumber,
        address: contact.address,
        allergies: contact.allergies,
        medicalConditions: contact.medicalConditions,
        createdAt: contact.createdAt,
        updatedAt: contact.updatedAt
      } : null,
      token: token
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

// ============================================
// 3. GET CONTACT
// ============================================
app.get('/contact/:userId', authenticateToken, async (req, res) => {
  try {
    const { userId } = req.params;

    // Verify user is accessing their own data
    if (req.user.userId !== userId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    const contact = await Contact.findOne({ userId: userId });

    if (!contact) {
      return res.status(404).json({
        success: false,
        message: 'Contact not found'
      });
    }

    res.json({
      contact: {
        name: contact.name,
        bloodGroup: contact.bloodGroup,
        emergencyContactNumber: contact.emergencyContactNumber,
        address: contact.address,
        allergies: contact.allergies,
        medicalConditions: contact.medicalConditions,
        createdAt: contact.createdAt,
        updatedAt: contact.updatedAt
      }
    });

  } catch (error) {
    console.error('Get contact error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

// ============================================
// 4. UPDATE CONTACT
// ============================================
app.put('/contact/:userId', authenticateToken, async (req, res) => {
  try {
    const { userId } = req.params;
    const { contact } = req.body;

    // Verify user is accessing their own data
    if (req.user.userId !== userId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // Find and update contact
    const updatedContact = await Contact.findOneAndUpdate(
      { userId: userId },
      {
        name: contact.name,
        bloodGroup: contact.bloodGroup,
        emergencyContactNumber: contact.emergencyContactNumber,
        address: contact.address,
        allergies: contact.allergies || '',
        medicalConditions: contact.medicalConditions || '',
        updatedAt: new Date()
      },
      { new: true, upsert: true }
    );

    res.json({
      success: true,
      contact: {
        name: updatedContact.name,
        bloodGroup: updatedContact.bloodGroup,
        emergencyContactNumber: updatedContact.emergencyContactNumber,
        address: updatedContact.address,
        allergies: updatedContact.allergies,
        medicalConditions: updatedContact.medicalConditions,
        createdAt: updatedContact.createdAt,
        updatedAt: updatedContact.updatedAt
      }
    });

  } catch (error) {
    console.error('Update contact error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

// ============================================
// 5. DELETE ACCOUNT
// ============================================
app.delete('/user/:userId', authenticateToken, async (req, res) => {
  try {
    const { userId } = req.params;

    // Verify user is deleting their own account
    if (req.user.userId !== userId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // Delete contact
    await Contact.deleteOne({ userId: userId });

    // Delete user
    await User.findByIdAndDelete(userId);

    res.json({
      success: true,
      message: 'Account deleted successfully'
    });

  } catch (error) {
    console.error('Delete account error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

// ============================================
// ERROR HANDLING
// ============================================
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    success: false,
    message: 'Something went wrong!'
  });
});

// Start Server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});