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
 * 支付/退款聚合详情 API
 *
 * 一次返回订单 + 资金交易 + 退款 + 分账 + 资金流水 + 回调 + 通知 + 异常单,
 * 详情页各区块共用同一份聚合结果, 不再逐区块拉取分页接口。
 */
export const OrderDetailApi = {
  /**
   * 普通支付订单聚合详情
   */
  getNormalDetail(id: string): Promise<Result<PayOrderDetailResult>> {
    return defHttp.get({ url: '/admin/order/normal-pay/detail', params: { id } });
  },

  /**
   * 网关支付订单聚合详情
   */
  getGatewayDetail(id: string): Promise<Result<PayOrderDetailResult>> {
    return defHttp.get({ url: '/admin/order/gateway-pay/detail', params: { id } });
  },

  /**
   * 退款订单聚合详情(含原支付交易与原订单摘要)
   */
  getRefundDetail(id: string): Promise<Result<RefundOrderDetailResult>> {
    return defHttp.get({ url: '/admin/order/refund/detail', params: { id } });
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

/** 支付订单聚合详情(普通/网关二选一, 其余分节按权限裁剪) */
export interface PayOrderDetailResult {
  /** 订单类型(normal/gateway) */
  orderType?: string;
  /** 普通支付订单 */
  normalOrder?: NormalOrderResult;
  /** 网关支付订单 */
  gatewayOrder?: GatewayOrderResult;
  /** 资金交易 */
  trade?: PayTradeResult;
  /** 退款记录 */
  refunds?: RefundOrderResult[];
  /** 分账记录(含明细) */
  allocs?: AllocOrderResult[];
  /** 资金流水 */
  fundFlows?: FundFlowResult[];
  /** 通道回调 */
  callbacks?: PayCallbackRecordResult[];
  /** 商户通知任务 */
  notices?: MchNoticeTaskResult[];
  /** 异常订单 */
  abnormalOrders?: AbnormalOrderResult[];
  /** 投诉工单(最多 50 条, 按投诉时间倒序) */
  complaints?: ComplaintResult[];
  /** 有权限的聚合区块(trade/refund/alloc/fundFlow/callback/notice/abnormal/complaint) */
  permittedSections?: string[];
}

/** 退款详情关联的原支付订单摘要 */
export interface RefundRelatedOrder {
  /** 原订单主键(回跳支付详情用) */
  id?: string;
  /** 原订单类型(normal/gateway) */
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

/** 退款订单聚合详情(退款单 + 原支付交易 + 原订单摘要 + 回调/通知) */
export interface RefundOrderDetailResult {
  /** 退款单 */
  refund?: RefundOrderResult;
  /** 原支付资金交易(原支付参数报文来源) */
  trade?: PayTradeResult;
  /** 原支付订单摘要 */
  order?: RefundRelatedOrder;
  /** 通道回调 */
  callbacks?: PayCallbackRecordResult[];
  /** 商户通知任务 */
  notices?: MchNoticeTaskResult[];
  /** 有权限的聚合区块(trade/callback/notice) */
  permittedSections?: string[];
}
