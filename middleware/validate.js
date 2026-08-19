/**
 * @middleware validate
 * @description Generic Zod-validation middleware factory.
 *              Compatible with both Zod v3 (.errors) and Zod v4 (.issues).
 *
 * @param {import("zod").ZodSchema} schema – a Zod schema to validate against
 * @returns Express middleware that validates req.body
 *
 * @example
 * const { registerSchema } = require("../validators/authValidator");
 * router.post("/register", validate(registerSchema), authController.register);
 */

const validate = (schema) => {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      // Zod v4 uses `issues`, Zod v3 uses `errors` — handle both
      const issueList =
        result.error.issues || result.error.errors || [];

      const errors = issueList.map((err) => ({
        field: err.path.join("."),
        message: err.message,
      }));

      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
    }

    // Replace req.body with parsed (and possibly transformed) data
    req.body = result.data;
    next();
  };
};

module.exports = { validate };
