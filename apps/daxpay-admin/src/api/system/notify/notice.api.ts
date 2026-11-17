import type { BaseEntity, PageResult, Result } from '#/types/web';

import { defHttp } from '#/api/request';

/**
 * 公告管理 API
 */
export const NotifyNoticeApi = {
  /**
   * 公告分页查询
   */
  page(params: NotifyNoticeQuery): Promise<Result<PageResult<NotifyNotice>>> {
    return defHttp.get({ url: '/notify/notice/page', params });
  },
  /**
   * 公告已读回执统计
   */
  readStat(id: string): Promise<Result<NotifyNoticeReadStat>> {
    return defHttp.get({ url: '/notify/notice/read-stat', params: { id } });
  },
  /**
   * 公告已读回执明细分页
   */
  readPage(params: NotifyNoticeReadPageQuery): Promise<Result<PageResult<NotifyNoticeReadDetail>>> {
    return defHttp.get({ url: '/notify/notice/read-page', params });
  },
  /**
   * 公告详情
   */
  findById(id: string): Promise<Result<NotifyNotice>> {
    return defHttp.get({ url: '/notify/notice/get', params: { id } });
  },
  /**
   * 新建公告
   */
  add(data: NotifyNoticeParam): Promise<Result<void>> {
    return defHttp.post({ url: '/notify/notice/add', data });
  },
  /**
   * 编辑公告
   */
  update(data: NotifyNoticeParam): Promise<Result<void>> {
    return defHttp.post({ url: '/notify/notice/update', data });
  },
  /**
   * 删除公告
   */
  delete(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/notify/notice/delete', params: { id } });
  },
  /**
   * 发布公告
   */
  publish(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/notify/notice/publish', params: { id } });
  },
  /**
   * 下线公告
   */
  offline(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/notify/notice/offline', params: { id } });
  },
};

/**
 * 公告参数(新建/编辑)
 */
export interface NotifyNoticeParam {
  /** 主键 */
  id?: string;
  /** 标题 */
  title?: string;
  /** 正文(Markdown) */
  content?: string;
  /** 重要程度(normal普通/important重要) */
  severity?: string;
  /** 是否置顶 */
  isTop?: boolean;
  /** 生效时间 */
  effectiveTime?: string;
  /** 过期时间 */
  expireTime?: string;
  /** 发布范围(ALL全员/ADMIN仅运营/MERCHANT仅商户) */
  audience?: string;
}

/**
 * 公告
 */
export interface NotifyNotice extends BaseEntity {
  /** 标题 */
  title?: string;
  /** 正文(Markdown) */
  content?: string;
  /** 重要程度 */
  severity?: string;
  /** 是否置顶 */
  isTop?: boolean;
  /** 生效时间 */
  effectiveTime?: string;
  /** 过期时间 */
  expireTime?: string;
  /** 发布范围(ALL全员/ADMIN仅运营/MERCHANT仅商户) */
  audience?: string;
  /** 状态(draft草稿/published发布/offline下线) */
  status?: string;
  /** 最后修改时间 */
  lastModifiedTime?: string;
}

/**
 * 公告已读回执统计
 */
export interface NotifyNoticeReadStat {
  /** 应读人数(当前受众集合内的启用非超管用户数) */
  expectCount?: number;
  /** 已读人数(不含忽略) */
  readCount?: number;
  /** 忽略人数(用户主动隐藏, 视同已处理) */
  ignoredCount?: number;
  /** 未读人数(应读 - 已读 - 忽略) */
  unreadCount?: number;
}

/**
 * 公告已读回执明细查询参数
 */
export interface NotifyNoticeReadPageQuery {
  /** 公告主键 */
  id: string;
  /** 筛选(read已读/unread未读/ignored忽略, 为空返回全部) */
  readState?: string;
  /** 当前页 */
  current?: number;
  /** 每页大小 */
  size?: number;
}

/**
 * 公告已读回执明细
 */
export interface NotifyNoticeReadDetail {
  /** 用户ID */
  userId?: string;
  /** 用户名称 */
  userName?: string;
  /** 登录账号 */
  account?: string;
  /** 端编码(admin运营/merchant商户) */
  clientCode?: string;
  /** 阅读时间(为空表示未读) */
  readTime?: string;
  /** 是否忽略 */
  isIgnored?: boolean;
}

export interface NotifyNoticeQuery {
  /** 当前页 */
  current?: number;
  /** 每页条数 */
  size?: number;
  /** 公告标题 */
  title?: string;
  /** 公告状态(工作台仅拉取已发布) */
  status?: string;
}
