const { body, validationResult } = require('express-validator');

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
  body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('role').isIn(['trainee', 'coach', 'owner', 'super_owner']).withMessage('Invalid role'),
  handleValidationErrors
];

const loginValidation = [
  body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
  body('password').notEmpty().withMessage('Password is required'),
  body('role').isIn(['trainee', 'coach', 'owner', 'super_owner']).withMessage('Invalid role'),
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
  body('name').trim().notEmpty().withMessage('Plan name is required'),
  body('description').optional().trim(),
  body('difficulty').optional().isIn(['beginner', 'intermediate', 'advanced']),
  handleValidationErrors
];

// Workout log validations
const workoutLogValidation = [
  body('traineeId').notEmpty().withMessage('Trainee ID is required'),
  body('exerciseId').notEmpty().withMessage('Exercise ID is required'),
  body('sets').isArray().withMessage('Sets must be an array'),
  body('duration').optional().isNumeric().withMessage('Duration must be numeric'),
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
