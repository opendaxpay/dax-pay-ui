import type { BaseEntity, PageResult, Result } from '#/types/web';

import { defHttp } from '#/api/request';

/**
 * 站内消息 API (运营端手工定向发送与发送台账)
 */
export const NotifyMessageApi = {
  /**
   * 发送站内消息(按商户管理员/指定用户定向投递)
   */
  send(data: NotifyMessageSendParam): Promise<Result<number>> {
    return defHttp.post({ url: '/notify/message/send', data });
  },
  /**
   * 已发消息分页查询(按发送批次聚合)
   */
  page(params: NotifyMessageQuery): Promise<Result<PageResult<NotifyMessageRecord>>> {
    return defHttp.get({ url: '/notify/message/page', params });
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
  /** 收件人数 */
  recipientCount?: number;
  /** 已读人数 */
  readCount?: number;
}
