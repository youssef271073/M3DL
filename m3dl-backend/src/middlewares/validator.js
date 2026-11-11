const { body, validationResult } = require('express-validator');
const { normalizeEmail } = require('../utils/helpers');

// Validation middleware
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  next();
};

// Auth validations
const registerValidation = [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').isEmail().withMessage('Valid email is required').customSanitizer(normalizeEmail),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('role').isIn(['trainee', 'coach', 'owner']).withMessage('Invalid role'),
  body('gender').optional().isIn(['male', 'female']).withMessage('Gender must be male or female'),
  // HIGH-6: validate phone format
  body('phone').optional({ nullable: true, checkFalsy: true })
    .isMobilePhone('any', { strictMode: false })
    .withMessage('Valid phone number required'),
  // Terms acceptance validation
  body('acceptedTerms').isBoolean().withMessage('Terms acceptance is required'),
  body('acceptedTerms').custom((value) => {
    if (value !== true) {
      throw new Error('You must accept the Terms & Conditions and Privacy Policy');
    }
    return true;
  }),
  handleValidationErrors
];

const loginValidation = [
  body('email').isEmail().withMessage('Valid email is required').customSanitizer(normalizeEmail),
  body('password').notEmpty().withMessage('Password is required'),
  handleValidationErrors
];

// Exercise validations
const exerciseValidation = [
  body('name').trim().notEmpty().withMessage('Exercise name is required'),
  body('category').optional().trim(),
  body('muscle').optional().trim(),
  body('equipment').optional().trim(),
  body('difficulty').optional().isIn(['beginner', 'intermediate', 'advanced']),
  handleValidationErrors
];

// Plan validations
const planValidation = [
  // Clients send either `name` (legacy) or `title` (current UI) — accept both
  // and require at least one, otherwise createPlan stored a null title.
  body('name').custom((value, { req }) => {
    const title = String(value || req.body.title || '').trim();
    if (!title) throw new Error('Plan name is required');
    return true;
  }),
  body('description').optional().trim(),
  body('difficulty').optional().isIn(['beginner', 'intermediate', 'advanced']),
  handleValidationErrors
];

// Workout log validations
const workoutLogValidation = [
  body('exerciseId').trim().notEmpty().withMessage('Exercise ID is required'),
  body('planId').optional({ nullable: true, checkFalsy: true }).trim(),
  body('dayNumber').optional({ nullable: true, checkFalsy: true }).isInt().withMessage('Day number must be numeric'),
  body('setNumber').optional({ nullable: true, checkFalsy: true }).isInt().withMessage('Set number must be numeric'),
  body('weightKg').optional({ nullable: true, checkFalsy: true }).isFloat().withMessage('Weight must be numeric'),
  body('reps').optional({ nullable: true, checkFalsy: true }).isInt().withMessage('Reps must be numeric'),
  body('note').optional({ nullable: true }).trim(),
  handleValidationErrors
];

// Payment validations
const paymentValidation = [
  body('packageId').notEmpty().withMessage('Package ID is required'),
  body('amount').isNumeric().withMessage('Amount must be numeric'),
  body('description').optional().trim(),
  handleValidationErrors
];

module.exports = {
  registerValidation,
  loginValidation,
  exerciseValidation,
  planValidation,
  workoutLogValidation,
  paymentValidation,
  handleValidationErrors
};
