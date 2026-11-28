import type { Result } from '#/types/web';

import { defHttp } from '#/api/request';

/**
 * 开发调试配置 API(平台配置-开发调试页签)
 */
export const DevDebugConfigApi = {
  /**
   * 获取开发调试配置(生效值 + 部署模式)
   */
  get(): Promise<Result<DevDebugConfig>> {
    return defHttp.get({ url: '/platform/config/dev-debug/get' });
  },
  /**
   * 更新开发调试配置(生产模式后端拒绝)
   */
  update(data: DevDebugConfigParam): Promise<Result<void>> {
    return defHttp.post({ url: '/platform/config/dev-debug/update', data });
  },
  /**
   * 恢复默认值(删除界面保存的配置, 生产模式后端拒绝)
   */
  reset(): Promise<Result<void>> {
    return defHttp.post({ url: '/platform/config/dev-debug/reset' });
  },
};

/**
 * 开发调试配置(配置完全由界面维护, 未保存过时返回内置默认值)
 */
export interface DevDebugConfig {
  /** 模拟授权开关(实际生效值, 生产模式恒为 false) */
  mockAuthSimEnabled?: boolean;
  /** mock 子应用基础地址(已去尾斜杠) */
  mockChannelBaseUrl?: string;
  /** 部署模式 */
  deploymentMode?: 'DEV' | 'PROD';
}

/**
 * 开发调试配置参数
 */
export interface DevDebugConfigParam {
  /** 模拟授权开关 */
  mockAuthSimEnabled?: boolean;
  /** mock 子应用基础地址(留空回落内置默认地址) */
  mockChannelBaseUrl?: string;
}
