import type { AxiosResponse } from '@vben/request';

import type { BaseEntity, MchEntity, PageResult, Result } from '#/types/web';

import { defHttp } from '#/api/request';

/**
 * 投诉工单管理 API(商户端, 商户自助处理)
 */
export const ComplaintApi = {
  /** 投诉单分页 */
  page(params: ComplaintQuery & { current?: number; size?: number }): Promise<Result<PageResult<ComplaintResult>>> {
    return defHttp.get({ url: '/mch/complaint/page', params });
  },

  /** 投诉单详情(附当前通道+平台能力集) */
  getById(id: string): Promise<Result<ComplaintResult>> {
    return defHttp.get({ url: '/mch/complaint/get-by-id', params: { id } });
  },

  /** 协商时间线 */
  negotiationList(complaintId: string): Promise<Result<ComplaintNegoResult[]>> {
    return defHttp.get({
      url: '/mch/complaint/negotiation-list',
      params: { complaintId },
    });
  },

  /** 回复留言(商户回复) */
  reply(data: ComplaintReplyParam): Promise<Result<void>> {
    return defHttp.post({ url: '/mch/complaint/reply', data });
  },

  /** 反馈完结 */
  finish(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/mch/complaint/finish', params: { id } });
  },

  /**
   * 单笔同步刷新(详情页手动触发)
   *
   * 按投诉单回查通道并落库, 同步执行, 返回刷新后的详情(含能力集)。
   */
  syncOne(id: string): Promise<Result<ComplaintResult>> {
    return defHttp.post({ url: '/mch/complaint/sync-one', params: { id } });
  },

  /** 上传处理凭证图片(返回通道侧图片凭证 token, 回复时引用) */
  uploadImage(data: ComplaintUploadImageParam): Promise<Result<string>> {
    return defHttp.post({ url: '/mch/complaint/upload-image', data });
  },

  /**
   * 用户投诉图片代理下载
   *
   * 后端直接返回二进制流而非统一 JSON 响应体, 必须用 responseReturn raw 取原始 AxiosResponse,
   * 否则统一响应拦截器会拿 Blob 的 code 字段做成功判定而误抛。
   */
  async downloadImage(complaintId: string, mediaId: string): Promise<Blob> {
    const response = await defHttp.get<AxiosResponse<Blob>>({
      url: '/mch/complaint/image',
      params: { complaintId, mediaId },
      responseReturn: 'raw',
      responseType: 'blob',
    });
    return response.data;
  },
};

/** 投诉单查询(商户归属由后端按登录态隔离, 不传 mchNo) */
export interface ComplaintQuery {
  /** 投诉平台: alipay/wechat */
  platform?: string;
  /** 统一状态: pending/processing/finished */
  status?: string;
  /** 是否已超时 */
  overdue?: boolean;
  /** 渠道投诉工单ID */
  channelComplaintId?: string;
  /** 平台投诉单号 */
  complaintNo?: string;
  /** 本地支付交易号 */
  tradeNo?: string;
  /** 应用编号 */
  appId?: string;
  /** 通道商户号(工作台子页锁定用, 只在本商户范围内过滤) */
  channelMchNo?: string;
}

/** 投诉单结果 */
export interface ComplaintResult extends MchEntity {
  /** 平台投诉单号 */
  complaintNo?: string;
  /** 支付通道 */
  channel?: string;
  /** 投诉平台: alipay/wechat/douyin */
  platform?: string;
  /** 支付产品形态码 */
  product?: string;
  /** 渠道商户号 */
  channelMchNo?: string;
  /** 通道商户名称 */
  channelMchName?: string;
  /** 渠道投诉工单ID */
  channelComplaintId?: string;
  /** 关联本地支付交易号 */
  tradeNo?: string;
  /** 商户侧交易号(平台上送通道的订单号) */
  outTradeNo?: string;
  /** 通道交易号 */
  outOrderNo?: string;
  /** 应用编号(关联交易反查回填, 可空) */
  appId?: string;
  /** 应用名称(由 appId 翻译) */
  appName?: string;
  /** 投诉涉及金额(分) */
  amount?: number;
  /** 关联交易金额(分, 按 tradeNo 反查支付单回填) */
  tradeAmount?: number;
  /** 投诉类型 */
  complaintType?: string;
  /** 投诉原因摘要 */
  complaintReason?: string;
  /** 投诉内容全文 */
  complaintContent?: string;
  /** 投诉时间(通道侧投诉发生时间) */
  complaintTime?: string;
  /** 投诉人名称 */
  payerName?: string;
  /** 投诉人联系方式(脱敏) */
  payerContact?: string;
  /** 用户投诉图片资源列表(JSON 数组字符串) */
  payerImageIds?: string;
  /** 顾客升级/补充内容(通道返回, 可空) */
  upgradeContent?: string;
  /** 通道投诉详情链接(可空) */
  complainUrl?: string;
  /** 统一状态 */
  status?: string;
  /** 通道原始状态 */
  channelStatus?: string;
  /** 通道处理时限 */
  deadline?: string;
  /** 是否已超时 */
  overdue?: boolean;
  /** 商家侧已回复次数 */
  replyCount?: number;
  /** 完结时间 */
  finishTime?: string;
  /** 最后同步时间 */
  syncTime?: string;
  /** 当前通道+平台支持的能力集(SYNC/REPLY/FINISH/UPLOAD/IMAGE), 列表与详情均下发 */
  abilities?: string[];
}

/** 投诉协商记录 */
export interface ComplaintNegoResult extends BaseEntity {
  /** 投诉单主表ID */
  complaintId?: string;
  /** 协商方向: user/merchant/platform */
  direction?: string;
  /** 留言内容 */
  content?: string;
  /** 图片凭证ID列表(JSON 数组字符串) */
  imageIds?: string;
  /** 记录来源 */
  source?: string;
  /** 处理人名称(本地回复时记录) */
  operatorName?: string;
  /** 协商发生时间 */
  negoTime?: string;
}

/** 投诉回复参数 */
export interface ComplaintReplyParam {
  id: string;
  content: string;
  imageTokens?: string[];
}

/** 投诉凭证图片上传参数 */
export interface ComplaintUploadImageParam {
  complaintId: string;
  fileName: string;
  fileBase64: string;
}
