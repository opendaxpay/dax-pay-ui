import type { UserOptionItem, UserOptionLoader, UserOptionQuery } from '@daxpay/ui-biz/components/user-select';

import type { PageResult, Result } from '#/types/web';

import { defHttp } from '#/api/request';

/**
 * 用户管理 API
 */
export const UserApi = {
  /**
   * 分页查询用户列表
   */
  page(params: UserQuery): Promise<Result<PageResult<User>>> {
    return defHttp.get({ url: '/user/admin/page', params });
  },
  /**
   * 用户下拉选项(选择器远程搜索用; 传 ids 时按 ID 精确回填, 不分页)
   *
   * silentError: 选择器为辅助控件, 权限不足或网络异常由前端降级为空列表, 不弹全局提示
   */
  options(params: UserOptionQuery): Promise<Result<UserOptionPageResult>> {
    return defHttp.get({ url: '/user/admin/options', params, silentError: true });
  },
  /**
   * 根据ID查询用户详情
   */
  findById(id: string): Promise<Result<User>> {
    return defHttp.get({ url: '/user/admin/get', params: { id } });
  },
  /**
   * 新增用户
   * 未传密码时由后端生成随机初始密码, 返回明文供一次性转告用户
   */
  add(data: User): Promise<Result<UserPasswordResult>> {
    return defHttp.post({ url: '/user/admin/add', data });
  },
  /**
   * 编辑用户
   */
  update(data: User): Promise<Result<void>> {
    return defHttp.post({ url: '/user/admin/update', data });
  },
  /**
   * 强制解绑用户邮箱
   * 用户邮箱本体失效时的管理员代管通道, 仅清空邮箱与验证状态, 不可指定新邮箱
   */
  unbindEmail(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/user/admin/unbind-email', params: { userId: id } });
  },
  /**
   * 封禁用户
   */
  ban(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/user/admin/ban', params: { userId: id } });
  },
  /**
   * 批量封禁用户
   */
  banBatch(userIds: string[]): Promise<Result<void>> {
    return defHttp.post({ url: '/user/admin/ban-batch', data: { userIds } });
  },
  /**
   * 锁定用户
   */
  lock(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/user/admin/lock', params: { userId: id } });
  },
  /**
   * 批量锁定用户
   */
  lockBatch(userIds: string[]): Promise<Result<void>> {
    return defHttp.post({ url: '/user/admin/lock-batch', data: { userIds } });
  },
  /**
   * 解锁用户
   */
  unlock(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/user/admin/unlock', params: { userId: id } });
  },
  /**
   * 批量解锁用户
   */
  unlockBatch(userIds: string[]): Promise<Result<void>> {
    return defHttp.post({ url: '/user/admin/unlock-batch', data: { userIds } });
  },
  /**
   * 重置密码
   * 由后端生成随机密码, 返回明文供一次性转告用户
   */
  restartPassword(id: string): Promise<Result<UserPasswordResult>> {
    return defHttp.post({ url: '/user/admin/restart-password', data: { userId: id } });
  },
  /**
   * 批量重置密码
   * 为每个用户独立生成随机密码, 返回明文列表
   */
  restartPasswordBatch(userIds: string[]): Promise<Result<UserPasswordResult[]>> {
    return defHttp.post({ url: '/user/admin/restart-password-batch', data: { userIds } });
  },
  /**
   * 校验账号是否已存在
   */
  existsAccountByClient(account: string, clientCode: string): Promise<Result<boolean>> {
    return defHttp.get({ url: '/user/check/exists-account-by-client', params: { account, clientCode } });
  },
  /**
   * 校验邮箱是否已存在
   */
  existsEmailByClient(email: string, clientCode: string): Promise<Result<boolean>> {
    return defHttp.get({ url: '/user/check/exists-email-by-client', params: { email, clientCode } });
  },
  /**
   * 删除用户(注销, 不可恢复)
   * 仅无主体挂靠的游离用户可删; 挂靠商户的用户会被拒绝, 须去对应商户的用户管理删除;
   * 内置超管不可删
   */
  delete(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/user/admin/delete', params: { userId: id } });
  },
};

/**
 * 用户角色 API
 */
export const UserRoleApi = {
  /**
   * 查询用户已分配的角色（单角色模式）
   */
  findRolesByUser(userId: string): Promise<Result<null | UserRole>> {
    return defHttp.get({ url: '/user/role/find-roles-by-user', params: { userId } });
  },
  /**
   * 查询用户已分配的角色ID列表
   */
  findRoleIdsByUser(userId: string): Promise<Result<string[]>> {
    return defHttp.get({ url: '/user/role/find-role-ids-by-user', params: { userId } });
  },
  /**
   * 查询用户可分配的角色列表（同终端）
   */
  findAssignableRolesByUser(userId: string): Promise<Result<UserRole[]>> {
    return defHttp.get({ url: '/user/role/find-assignable-roles-by-user', params: { userId } });
  },
  /**
   * 保存用户角色分配（单角色模式）
   */
  saveAssign(userId: string, roleId: string): Promise<Result<void>> {
    return defHttp.post({ url: '/user/role/save-assign', data: { userId, roleId } });
  },
};

/**
 * 用户信息
 */
export interface User {
  /** 用户ID */
  id?: string;
  /** 用户名称 */
  name?: string;
  /** 用户账号 */
  account?: string;
  /** 邮箱 */
  email?: string;
  /** 手机号 */
  phone?: string;
  /** 客户端编码 */
  clientCode?: string;
  /** 状态 */
  status?: string;
  /** 是否管理员 */
  administrator?: boolean;
  /** 角色名称(单角色模式, 后端存 i18nKey 由 $t 渲染; 内置超管无角色) */
  roleName?: string;
  /** 角色编码(i18nKey 缺翻译时的兜底展示) */
  roleCode?: string;
  /** 密码（新增/编辑时使用） */
  password?: string;
  /** 创建时间 */
  createTime?: string;
  /** 最后登录时间 */
  lastLoginTime?: string;
  /** 最后登录 IP */
  lastLoginIp?: string;
  /** 登录次数 */
  loginCount?: number;
  /** 头像 */
  avatar?: string;
  /** 密码过期时间 (UTC ISO), 为空表示未设置有效期 */
  passwordExpireTime?: string;
  /** 上次修改密码时间 (UTC ISO) */
  lastChangePasswordTime?: string;
  /** 是否初始密码（管理员代设, 需用户首次登录修改） */
  initialPassword?: boolean;
}

/**
 * 用户查询参数
 */
export interface UserQuery {
  /** 当前页 */
  current: number;
  /** 每页大小 */
  size: number;
  /** 用户名称 */
  name?: string;
  /** 用户账号 */
  account?: string;
  /** 邮箱 */
  email?: string;
  /** 客户端编码 */
  clientCode?: string;
  /** 状态 */
  status?: string;
}

/**
 * 用户角色
 */
export interface UserRole {
  /** 角色ID */
  id?: string;
  /** 角色编码 */
  code?: string;
  /** 国际化key */
  i18nKey?: string;
  /** 客户端编码 */
  clientCode?: string;
}

/**
 * 用户新增表单
 */
export interface UserAddForm {
  /** 用户名称 */
  name?: string;
  /** 用户账号 */
  account?: string;
  /** 密码 */
  password?: string;
  /** 确认密码 */
  confirmPassword?: string;
}

/**
 * 重置密码表单
 */
export interface ResetPasswordForm {
  /** 新密码 */
  newPassword?: string;
  /** 确认密码 */
  confirmPassword?: string;
}

/**
 * 初始密码结果(重置/新建未传密码时由后端生成, 明文仅本次响应返回一次)
 */
export interface UserPasswordResult {
  /** 用户ID */
  userId?: string;
  /** 登录账号 */
  account?: string;
  /** 用户名称 */
  name?: string;
  /** 初始密码明文 */
  password?: string;
}

/** 用户下拉选项(精简结构, 仅选择器展示所需字段) */
export interface UserOptionResult {
  /** 用户ID */
  id: string;
  /** 用户名称 */
  name: string;
  /** 登录账号 */
  account: string;
  /** 身份域编码 admin / agent / merchant */
  clientCode: string;
  /** 状态 normal / lock / ban */
  status: string;
}

/** 用户下拉选项响应(按 ids 回填时不分页, 直接返回 records + total) */
export interface UserOptionPageResult {
  /** 用户选项列表 */
  records: UserOptionResult[];
  /** 匹配总数 */
  total: number;
}

/** 运营端用户选择器数据加载器(共享组件注入用) */
export const userOptionLoader: UserOptionLoader = async (query) => {
  const { data } = await UserApi.options(query);
  const records: UserOptionItem[] = data?.records ?? [];
  return { records, total: Number(data?.total) || 0 };
};
