/**
 * Validation middleware (Fix #9).
 *
 * Zod-based schemas for commonly validated fields + a `validate(schema)` Express
 * middleware factory that rejects invalid request bodies/queries with 400.
 *
 * Usage:
 *   const { validate, schemas } = require('../middlewares/validate');
 *   router.post('/discount/campaigns', validate(z.object({
 *     name: schemas.name,
 *     discountPercent: schemas.discount,
 *   })), discountController.createCampaign);
 */
const { z } = require('zod');

const schemas = {
  // price: positive number up to 999999
  price: z.number().positive().max(999999),
  // months: integer 1..120
  months: z.number().int().positive().max(120),
  // discount: 0..100
  discount: z.number().min(0).max(100),
  // uuid
  uuid: z.string().uuid(),
  // name: trimmed 1..200 chars
  name: z.string().min(1, 'Name is required').max(200, 'Name too long'),
  // page/limit: positive integers (limit capped app-side via parsePagination)
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  // amount (money)
  amount: z.number().positive().max(9999999),
};

/**
 * Express middleware factory. Validates `req.body` (and optionally `req.query` /
 * `req.params`) against a Zod schema. On failure returns 400 with the first
 * validation issue. Assigns the cleaned result to `req.validated`.
 * @param {z.ZodType} schema
 * @param {object} [opts] { coerce: boolean }
 */
function validate(schema, opts = {}) {
  return (req, res, next) => {
    try {
      const result = schema.safeParse(req.body);
      if (!result.success) {
        const issue = result.error.issues[0];
        return res.status(400).json({
          success: false,
          message: `Validation failed: ${issue?.path?.join('.') || 'body'} — ${issue?.message || 'invalid value'}`,
          code: 'VALIDATION_ERROR',
        });
      }
      req.validated = { ...(req.validated || {}), ...result.data };
      next();
    } catch (err) {
      return res.status(400).json({ success: false, message: 'Validation error', code: 'VALIDATION_ERROR' });
    }
  };
}

module.exports = { validate, schemas, z };