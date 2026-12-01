import type { MchNoticeTaskResult } from '#/api/payment/notice/mch-notice.api';
import type { AbnormalOrderResult } from '#/api/payment/order/abnormal-order.api';
import type { AllocOrderResult } from '#/api/payment/order/alloc-order.api';
import type { ComplaintResult } from '#/api/payment/order/complaint.api';
import type { GatewayOrderResult } from '#/api/payment/order/gateway-order.api';
import type { NormalOrderResult } from '#/api/payment/order/normal-order.api';
import type { PayTradeResult } from '#/api/payment/order/pay-trade.api';
import type { RefundOrderResult } from '#/api/payment/order/refund-order.api';
import type { PayCallbackRecordResult } from '#/api/payment/record/callback-record.api';
import type { FundFlowResult } from '#/api/payment/record/fund-flow.api';
import type { Result } from '#/types/web';

import { defHttp } from '#/api/request';

/**
 * 支付 / 退款聚合详情 API(商户端)
 *
 * 聚合端点一次返回订单(普通/网关) + 资金交易 + 退款 + 分账 + 资金流水 +
 * 通道回调 + 商户通知 + 异常单 + 投诉工单, 并对各区块做权限裁剪(permittedSections)。
 * 商户维度由登录上下文强制, 入参仅需主键 id。
 */
export const OrderDetailApi = {
  /**
   * 普通支付订单聚合详情
   */
  getNormalDetail(id: string): Promise<Result<PayOrderDetailResult>> {
    return defHttp.get({ url: '/mch/order/normal-pay/detail', params: { id } });
  },

  /**
   * 网关支付订单聚合详情
   */
  getGatewayDetail(id: string): Promise<Result<PayOrderDetailResult>> {
    return defHttp.get({ url: '/mch/order/gateway-pay/detail', params: { id } });
  },

  /**
   * 退款订单聚合详情(含原支付交易与关联订单摘要)
   */
  getRefundDetail(id: string): Promise<Result<RefundOrderDetailResult>> {
    return defHttp.get({ url: '/mch/order/refund/detail', params: { id } });
  },
};

/** 详情聚合区块标识(后端按权限裁剪后下发) */
export type PayDetailSection =
  | 'abnormal'
  | 'alloc'
  | 'callback'
  | 'complaint'
  | 'fundFlow'
  | 'notice'
  | 'refund'
  | 'trade';

/** 支付详情聚合结果 */
export interface PayOrderDetailResult {
  /** 订单类型(normal-普通支付/gateway-网关支付) */
  orderType?: string;
  /** 普通支付订单(订单类型为 normal 时下发) */
  normalOrder?: NormalOrderResult;
  /** 网关支付订单(订单类型为 gateway 时下发) */
  gatewayOrder?: GatewayOrderResult;
  /** 资金交易(未拉起支付时不生成) */
  trade?: PayTradeResult;
  /** 退款记录 */
  refunds?: RefundOrderResult[];
  /** 分账记录 */
  allocs?: AllocOrderResult[];
  /** 资金流水 */
  fundFlows?: FundFlowResult[];
  /** 通道回调记录 */
  callbacks?: PayCallbackRecordResult[];
  /** 商户通知任务 */
  notices?: MchNoticeTaskResult[];
  /** 异常订单 */
  abnormalOrders?: AbnormalOrderResult[];
  /** 投诉工单(最多 50 条) */
  complaints?: ComplaintResult[];
  /** 当前用户可见的区块(trade/refund/alloc/fundFlow/callback/notice/abnormal/complaint) */
  permittedSections?: string[];
}

/** 退款详情关联的原支付订单摘要 */
export interface RefundRelatedOrder {
  /** 原订单主键(用于回跳支付详情) */
  id?: string;
  /** 订单类型(normal-普通支付/gateway-网关支付) */
  orderType?: string;
  /** 平台业务单号 */
  orderNo?: string;
  /** 商户业务单号 */
  bizOrderNo?: string;
  /** 订单标题 */
  title?: string;
  /** 订单金额(分) */
  amount?: number;
  /** 业务状态 */
  status?: string;
  /** 支付成功时间 */
  payTime?: string;
  /** 创建时间 */
  createTime?: string;
}

/** 退款详情聚合结果 */
export interface RefundOrderDetailResult {
  /** 退款订单 */
  refund?: RefundOrderResult;
  /** 原支付资金交易 */
  trade?: PayTradeResult;
  /** 原支付订单摘要 */
  order?: RefundRelatedOrder;
  /** 通道回调记录(含退款回调) */
  callbacks?: PayCallbackRecordResult[];
  /** 商户通知任务(退款事件) */
  notices?: MchNoticeTaskResult[];
  /** 当前用户可见的区块(trade/callback/notice) */
  permittedSections?: string[];
}
