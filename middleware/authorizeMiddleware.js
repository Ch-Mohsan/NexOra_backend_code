/**
 * @middleware authorize
 * @description Role-based and permission-based access control.
 *
 * @example
 * // Only admins
 * router.get("/admin", protect, authorize({ roles: ["admin"] }), handler);
 *
 * // Users with specific permission
 * router.get("/logs", protect, authorize({ permissions: ["view_logs"] }), handler);
 *
 * // Either admin OR has manage_campaigns permission
 * router.get("/campaigns",
 *   protect,
 *   authorize({ roles: ["admin"], permissions: ["manage_campaigns"] }),
 *   handler
 * );
 */

const authorize = ({ roles = [], permissions = [] } = {}) => {
  return (req, res, next) => {
    const user = req.user;

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Not authorized — authentication required",
      });
    }

    // Check if user's role matches any of the allowed roles
    const hasRole = roles.length === 0 || roles.includes(user.role);

    // Check if user has at least one of the required permissions
    const hasPermission =
      permissions.length === 0 ||
      permissions.some((perm) => user.permissions.includes(perm));

    // Grant access if user has the right role OR the right permission
    if (hasRole || hasPermission) {
      return next();
    }

    return res.status(403).json({
      success: false,
      message: "Forbidden — you do not have the required privileges",
    });
  };
};

module.exports = { authorize };
