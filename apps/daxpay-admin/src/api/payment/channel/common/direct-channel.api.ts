import type { Result } from '#/types/web';

import { defHttp } from '#/api/request';

/// # 直连通道管理端通用接口
///
/// 默认路径（多数直连通道）：
/// `/admin/{channel}/direct-channel-merchant/{create|find-key-config|save-key-config}`。
/// 少数通道路径不同（如 helipay/jeepay 为 `/channel-merchant` + `/key-config`，
/// 富友互联网直连为 `/rsa-channel-merchant` + `/rsa-key-config`），由调用方通过 [DirectChannelApiUrls] 覆盖。

export interface DirectChannelApiUrls {
  /// 建档地址（完整路径）
  create?: string;
  /// 查询密钥配置地址（完整路径）
  find?: string;
  /// 保存密钥配置地址（完整路径）
  save?: string;
}

export function createDirectChannelApi(channel: string, urls?: DirectChannelApiUrls) {
  const base = `/admin/${channel}/direct-channel-merchant`;
  return {
    /// 建档(创建通道商户绑定), 返回新建的通道商户号
    create(data: Record<string, any>): Promise<Result<string>> {
      return defHttp.post({ url: urls?.create || `${base}/create`, data });
    },
    /// 查询密钥配置(记录不存在时后端会创建默认行)
    findKeyConfig(params: Record<string, any>): Promise<Result<Record<string, any>>> {
      return defHttp.get({ url: urls?.find || `${base}/find-key-config`, params });
    },
    /// 保存密钥配置(空值不覆盖, 未修改的敏感字段不要上送)
    saveKeyConfig(data: Record<string, any>): Promise<Result<void>> {
      return defHttp.post({ url: urls?.save || `${base}/save-key-config`, data });
    },
  };
}
