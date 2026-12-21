// server/controllers/admin/index.js
// File tong hop: re-export tat ca ham tu cac controller con.
// adminRoutes.js chi can import tu mot dau moi: require('../controllers/admin')
// Khi them tinh nang moi chi can tao file moi va export them o day.

const dashboard = require('./dashboardController');
const product = require('./productAdminController');
const order = require('./orderAdminController');
const user = require('./userAdminController');
const coupon = require('./couponAdminController');
const category = require('./categoryAdminController');

module.exports = {
  // -------- Dashboard --------
  dashboard: dashboard.dashboard,

  // -------- Products --------
  listProducts: product.listProducts,
  getProduct: product.getProduct,
  createProduct: product.createProduct,
  updateProduct: product.updateProduct,
  deleteProduct: product.deleteProduct,
  deleteProductPermanently: product.deleteProductPermanently,
  updateStock: product.updateStock,

  // -------- Categories --------
  listCategories: category.listCategories,
  createCategory: category.createCategory,
  updateCategory: category.updateCategory,
  deleteCategory: category.deleteCategory,

  // -------- Orders --------
  listOrders: order.listOrders,
  getOrder: order.getOrder,
  updateOrderStatus: order.updateOrderStatus,

  // -------- Users --------
  listUsers: user.listUsers,

  // -------- Coupons --------
  listCoupons: coupon.listCoupons,
  createCoupon: coupon.createCoupon,
  updateCoupon: coupon.updateCoupon,
  deleteCoupon: coupon.deleteCoupon,
};
