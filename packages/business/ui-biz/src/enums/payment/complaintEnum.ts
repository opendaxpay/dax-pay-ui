/**
 * 投诉类型展示映射
 *
 * 通道投诉类型多为通道原始值：微信 complaints-v2 的 problem_type 为英文枚举，
 * 支付宝为中文标签（无需映射）。此处收敛英文枚举的 i18n key，未知值原样展示。
 */
export const complaintTypeI18nMap: Record<string, string> = {
  /** 退款问题 */
  REFUND: 'payment.order.complaint.type.refund',
  /** 服务未生效 */
  SERVICE_NOT_WORK: 'payment.order.complaint.type.serviceNotWork',
  /** 重复支付 */
  MULTIPLE_PAYMENT: 'payment.order.complaint.type.multiplePayment',
  /** 未收到商品 */
  PRODUCT_NOT_RECEIVED: 'payment.order.complaint.type.productNotReceived',
  /** 商品质量问题 */
  PRODUCT_QUALITY: 'payment.order.complaint.type.productQuality',
  /** 服务与描述不符 */
  SERVICE_NOT_AS_DESCRIBED: 'payment.order.complaint.type.serviceNotAsDescribed',
  /** 未经授权的支付 */
  UNAUTHORIZED_PAYMENT: 'payment.order.complaint.type.unauthorizedPayment',
  /** 其他问题 */
  OTHERS: 'payment.order.complaint.type.others',
};
