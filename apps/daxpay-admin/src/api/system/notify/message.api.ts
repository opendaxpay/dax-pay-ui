import type { BaseEntity, PageResult, Result } from '#/types/web';

import { defHttp } from '#/api/request';

/**
 * 站内消息 API (运营端手工定向发送与发送台账)
 */
export const NotifyMessageApi = {
  /**
   * 发送站内消息(按商户管理员/指定用户定向投递)
   */
  send(data: NotifyMessageSendParam): Promise<Result<NotifySendReport>> {
    return defHttp.post({ url: '/notify/message/send', data });
  },
  /**
   * 已发消息分页查询(按发送批次聚合)
   */
  page(params: NotifyMessageQuery): Promise<Result<PageResult<NotifyMessageRecord>>> {
    return defHttp.get({ url: '/notify/message/page', params });
  },
  /**
   * 撤回站内消息(按批次号整批撤回, 撤回后所有收件人不再可见)
   */
  revoke(bizNo: string): Promise<Result<void>> {
    return defHttp.post({ url: '/notify/message/revoke', data: { bizNo } });
  },
  /**
   * 收件人明细分页查询(按批次号, 可按阅读状态筛选)
   */
  recipientPage(params: NotifyMessageRecipientQuery): Promise<Result<PageResult<NotifyMessageRecipientRecord>>> {
    return defHttp.get({ url: '/notify/message/recipient-page', params });
  },
};

/**
 * 站内消息发送参数
 */
export interface NotifyMessageSendParam {
  /** 收件人类型(MCH_ADMIN商户管理员/USER指定用户) */
  targetType: 'MCH_ADMIN' | 'USER';
  /** 目标商户号(收件人类型为 MCH_ADMIN 时必填) */
  targetNo?: string;
  /** 指定收件人用户ID列表(收件人类型为 USER 时必填) */
  targetUserIds?: string[];
  /** 标题 */
  title: string;
  /** 正文 */
  content: string;
  /** 跳转路径(站内路由, 可为空) */
  link?: string;
  /** 消息级别(normal普通/important重要, 为空按普通) */
  level?: 'important' | 'normal';
}

/**
 * 已发消息查询参数
 */
export interface NotifyMessageQuery {
  /** 发送人用户ID(可选, 为空查看全部发送人) */
  senderId?: string;
  /** 标题关键字 */
  keyword?: string;
  /** 消息类型(空=全部; manual=手工发送; system=系统消息) */
  bizType?: string;
  /** 撤回状态(true已撤回/false未撤回, 为空查全部) */
  revoked?: boolean;
  /** 当前页 */
  current?: number;
  /** 每页大小 */
  size?: number;
}

/**
 * 已发消息台账行(按发送批次聚合)
 */
export interface NotifyMessageRecord extends BaseEntity {
  /** 批次号(一次发送共享) */
  bizNo?: string;
  /** 消息类型(manual=手工发送; system=系统消息) */
  bizType?: string;
  /** 消息类型名称 */
  bizTypeDesc?: string;
  /** 标题 */
  title?: string;
  /** 正文 */
  content?: string;
  /** 跳转路径 */
  link?: string;
  /** 消息级别(normal普通/important重要) */
  level?: string;
  /** 发送人用户ID */
  senderId?: string;
  /** 发送人端编码(admin运营) */
  senderClient?: string;
  /** 发送人名称(系统消息为空) */
  senderName?: string;
  /** 是否已撤回 */
  revoked?: boolean;
  /** 收件人数 */
  recipientCount?: number;
  /** 已读人数 */
  readCount?: number;
}

/**
 * 站内消息投递报告
 */
export interface NotifySendReport {
  /** 目标收件人数(解析去重后, 含被上限截断的部分) */
  targetCount?: number;
  /** 实际投递行数 */
  deliveredCount?: number;
  /** 未全量投递原因(截断/解析渲染失败等, 全量投递为空) */
  failReason?: string;
}

/**
 * 收件人明细查询参数
 */
export interface NotifyMessageRecipientQuery {
  /** 批次号 */
  bizNo: string;
  /** 阅读状态(read已读/unread未读, 为空查全部) */
  readState?: 'read' | 'unread';
  /** 当前页 */
  current?: number;
  /** 每页大小 */
  size?: number;
}

/**
 * 收件人明细行
 */
export interface NotifyMessageRecipientRecord {
  /** 收件用户ID */
  userId?: string;
  /** 用户名称(收件人被删除时为空) */
  userName?: string;
  /** 登录账号 */
  username?: string;
  /** 接收方端编码(admin运营/merchant商户) */
  clientCode?: string;
  /** 是否已读 */
  isRead?: boolean;
  /** 阅读时间 */
  readTime?: string;
}
