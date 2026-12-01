import type { AxiosResponse } from '@vben/request';

import type { BaseEntity, MchEntity, PageResult, Result } from '#/types/web';

import { defHttp } from '#/api/request';

/**
 * 投诉工单管理 API(运营端, 代商户处理)
 */
export const ComplaintApi = {
  /** 投诉单分页 */
  page(params: ComplaintQuery & { current?: number; size?: number }): Promise<Result<PageResult<ComplaintResult>>> {
    return defHttp.get({ url: '/admin/complaint/page', params });
  },

  /** 投诉单详情(附当前通道+平台能力集) */
  getById(id: string): Promise<Result<ComplaintResult>> {
    return defHttp.get({ url: '/admin/complaint/get-by-id', params: { id } });
  },

  /** 协商时间线 */
  negotiationList(complaintId: string): Promise<Result<ComplaintNegoResult[]>> {
    return defHttp.get({
      url: '/admin/complaint/negotiation-list',
      params: { complaintId },
    });
  },

  /** 投诉回调记录(按接收时间倒序, 最多 50 条) */
  notifyRecordList(complaintId: string): Promise<Result<ComplaintNotifyRecordResult[]>> {
    return defHttp.get({
      url: '/admin/complaint/notify-record/list',
      params: { complaintId },
    });
  },

  /** 回复留言(平台代商户) */
  reply(data: ComplaintReplyParam): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/complaint/reply', data });
  },

  /** 反馈完结 */
  finish(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/complaint/finish', params: { id } });
  },

  /** 上传处理凭证图片(返回通道侧图片凭证 token, 回复时引用) */
  uploadImage(data: ComplaintUploadImageParam): Promise<Result<string>> {
    return defHttp.post({ url: '/admin/complaint/upload-image', data });
  },

  /**
   * 用户投诉图片代理下载
   *
   * 后端直接返回二进制流而非统一 JSON 响应体, 必须用 responseReturn raw 取原始 AxiosResponse,
   * 否则统一响应拦截器会拿 Blob 的 code 字段做成功判定而误抛。
   */
  async downloadImage(complaintId: string, mediaId: string): Promise<Blob> {
    const response = await defHttp.get<AxiosResponse<Blob>>({
      url: '/admin/complaint/image',
      params: { complaintId, mediaId },
      responseReturn: 'raw',
      responseType: 'blob',
    });
    return response.data;
  },

  /**
   * 手动触发投诉同步(异步执行, 立即返回任务ID)
   *
   * 不传参数为全量同步(全部启用通道商户), 传参则只同步指定通道商户。
   */
  syncNow(data?: ComplaintSyncParam): Promise<Result<string>> {
    return defHttp.post({ url: '/admin/complaint/sync-now', data });
  },

  /**
   * 单笔同步刷新(详情页手动触发)
   *
   * 按投诉单回查通道并落库, 同步执行, 返回刷新后的详情(含能力集)。
   */
  syncOne(id: string): Promise<Result<ComplaintResult>> {
    return defHttp.post({ url: '/admin/complaint/sync-one', params: { id } });
  },

  /** 同步轮次分页 */
  syncTaskPage(
    params: ComplaintSyncTaskQuery & { current?: number; size?: number },
  ): Promise<Result<PageResult<ComplaintSyncTask>>> {
    return defHttp.get({ url: '/admin/complaint/sync-task/page', params });
  },

  /** 同步轮次详情(轮询单条状态) */
  getSyncTask(id: string): Promise<Result<ComplaintSyncTask>> {
    return defHttp.get({ url: '/admin/complaint/sync-task/get', params: { id } });
  },

  /** 某轮同步的通道商户明细 */
  syncRecordList(taskId: string): Promise<Result<ComplaintSyncRecord[]>> {
    return defHttp.get({ url: '/admin/complaint/sync-record/list', params: { taskId } });
  },

  /** 重试单个通道商户(异步执行, 返回新任务ID) */
  retrySyncRecord(recordId: string): Promise<Result<string>> {
    return defHttp.post({ url: '/admin/complaint/sync-record/retry', params: { recordId } });
  },

  /** 启用中的通道商户候选(手动同步指定范围的下拉数据源) */
  syncCandidates(): Promise<Result<ComplaintSyncCandidate[]>> {
    return defHttp.get({ url: '/admin/complaint/sync-candidates' });
  },
};

/** 投诉单查询 */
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
  /** 商户号 */
  mchNo?: string;
  /** 渠道商户号 */
  channelMchNo?: string;
  /** 通道商户名称 */
  channelMchName?: string;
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

/** 投诉回调记录 */
export interface ComplaintNotifyRecordResult {
  /** 主键 */
  id: string;
  /** 回调通知号 */
  notifyId?: string;
  /** 回调事件类型 */
  eventType?: string;
  /** 回调动作类型 */
  actionType?: string;
  /** 处理状态: success/failed/skipped */
  status?: string;
  /** 触发的同步任务号 */
  taskId?: string;
  /** 失败原因 */
  errorMsg?: string;
  /** 接收时间 */
  createTime?: string;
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

/**
 * 投诉同步参数
 *
 * 全部为空时同步全部启用通道商户; 传 channelMchNo 时只同步该通道商户。
 */
export interface ComplaintSyncParam {
  /** 商户号 */
  mchNo?: string;
  /** 通道商户号 */
  channelMchNo?: string;
  /** 支付通道 */
  channel?: string;
  /** 支付产品形态码 */
  product?: string;
}

/** 投诉同步轮次查询 */
export interface ComplaintSyncTaskQuery {
  /** 触发方式: auto/auto_deep/manual/callback */
  triggerType?: string;
  /** 轮次状态: RUNNING/SUCCESS/PARTIAL/FAILED/SKIPPED */
  status?: string;
}

/** 投诉同步轮次 */
export interface ComplaintSyncTask {
  /** 轮次ID */
  id: string;
  /** 触发方式: auto(定时)/auto_deep(深度补拉)/manual(手动)/callback(回调) */
  triggerType: 'auto' | 'auto_deep' | 'callback' | 'manual';
  /** 触发人(手动触发时的操作人) */
  operator?: string;
  /** 同步范围-商户号 */
  mchNo?: string;
  /** 同步范围-通道商户号 */
  channelMchNo?: string;
  /** 同步范围-通道商户名称(商户已删除时为空) */
  channelMerchantName?: string;
  /** 同步范围-支付通道 */
  channel?: string;
  /** 同步范围-支付产品形态码 */
  product?: string;
  /** 通道投诉单号(回调任务单笔回查目标) */
  channelComplaintId?: string;
  /** 拉取时间窗开始 */
  windowStart: string;
  /** 拉取时间窗结束 */
  windowEnd: string;
  /** 开始时间 */
  startTime: string;
  /** 结束时间 */
  endTime?: string;
  /** 轮次状态 */
  status: 'failed' | 'partial' | 'running' | 'skipped' | 'success';
  /** 通道商户总数 */
  totalCount: number;
  /** 成功商户数 */
  successCount: number;
  /** 失败商户数 */
  failCount: number;
  /** 跳过商户数 */
  skipCount: number;
  /** 通道侧拉取条数 */
  fetchedCount: number;
  /** 本地落库条数 */
  savedCount: number;
  /** 总耗时(毫秒) */
  costMs?: number;
  /** 失败/跳过原因 */
  errorMsg?: string;
  /** 创建时间 */
  createTime?: string;
}

/** 投诉同步明细(单个通道商户) */
export interface ComplaintSyncRecord {
  /** 明细ID */
  id: string;
  /** 所属轮次ID */
  taskId: string;
  /** 商户号 */
  mchNo: string;
  /** 通道商户号 */
  channelMchNo: string;
  /** 通道商户名称(商户已删除时为空) */
  channelMerchantName?: string;
  /** 支付通道 */
  channel: string;
  /** 支付产品形态码 */
  product: string;
  /** 明细状态 */
  status: 'failed' | 'skipped' | 'success';
  /** 通道侧拉取条数 */
  fetchedCount: number;
  /** 本地落库条数 */
  savedCount: number;
  /** 耗时(毫秒) */
  costMs?: number;
  /** 失败/跳过原因 */
  errorMsg?: string;
}

/** 投诉同步候选通道商户 */
export interface ComplaintSyncCandidate {
  /** 商户号 */
  mchNo: string;
  /** 通道商户号 */
  channelMchNo: string;
  /** 通道商户名称 */
  channelMerchantName?: string;
  /** 支付通道 */
  channel?: string;
  /** 支付产品形态码 */
  product?: string;
}
