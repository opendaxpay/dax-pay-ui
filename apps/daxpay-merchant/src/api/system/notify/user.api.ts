import type { Result } from '#/types/web';

import { defHttp } from '#/api/request';

/**
 * 用户端通知 API(当前登录用户)
 */
export const NotifyUserApi = {
  /**
   * 未读数
   */
  unreadCount(): Promise<Result<NotifyUnreadCount>> {
    return defHttp.get({ url: '/notify/user/unread-count' });
  },
  /**
   * 铃铛通知列表
   */
  page(params?: {
    /** 业务事件码前缀(如 mch / trade, 为空不筛选, 仅对个人消息生效) */
    bizTypePrefix?: string;
    /** 消息级别筛选(normal普通/important重要, 为空不筛选) */
    level?: string;
    /** 是否只看未读 */
    onlyUnread?: boolean;
  }): Promise<Result<NotifyNoticeBrief[]>> {
    return defHttp.get({ url: '/notify/user/page', params });
  },
  /**
   * 查看详情(独立请求, 不复用列表数据)
   */
  detail(type: string, id: string): Promise<Result<NotifyNoticeBrief>> {
    return defHttp.get({ url: '/notify/user/detail', params: { type, id } });
  },
  /**
   * 标记单条已读
   */
  read(type: string, id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/notify/user/read', params: { type, id } });
  },
  /**
   * 全部已读(清空)
   */
  readAll(): Promise<Result<void>> {
    return defHttp.post({ url: '/notify/user/read-all' });
  },
  /**
   * 忽略(隐藏)
   */
  ignore(type: string, id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/notify/user/ignore', params: { type, id } });
  },
};

/**
 * 未读数
 */
export interface NotifyUnreadCount {
  /** 公告未读数 */
  noticeCount?: number;
  /** 个人消息未读数 */
  messageCount?: number;
  /** 合计未读数 */
  total?: number;
}

/**
 * 通知项(铃铛, 公告与个人消息统一结构)
 */
export interface NotifyNoticeBrief {
  /** 主键 */
  id?: string;
  /** 通知类型(notice公告/message个人消息) */
  type?: string;
  /** 标题 */
  title?: string;
  /** 内容摘要 */
  message?: string;
  /** 重要程度(公告专用) */
  severity?: string;
  /** 是否置顶(公告专用) */
  isTop?: boolean;
  /** 是否已读 */
  isRead?: boolean;
  /** 跳转链接(个人消息专用) */
  link?: string;
  /** 创建时间 */
  createTime?: string;
  /** 业务事件码(个人消息专用, 如 mch.enabled / trade.notice.exhausted) */
  bizType?: string;
  /** 业务单号(个人消息专用) */
  bizNo?: string;
  /** 业务主键ID(个人消息专用, 后端 Long) */
  bizId?: string;
  /** 消息级别(normal普通/important重要), 公告由 severity 映射 */
  level?: string;
  /** 接收方端(个人消息专用: admin运营/merchant商户) */
  clientCode?: string;
  /** 聚合计数(高频事件同一时间窗内的累计条数, 通常为 1) */
  bizCount?: number;
}
