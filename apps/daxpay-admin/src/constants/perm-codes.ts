/**
 * 权限码常量（与后端 @PermCode 扫描结果 menuCode:code 保持一致）
 *
 * ## 方案阅读
 *
 * | 要点 | 说明 |
 * |------|------|
 * | 与后端对齐 | 值 = `menuCode:action`；后端 `platform.core.code.PermCodes`（MENU + Action，非完整码） |
 * | 命名 | 码字符串 kebab-case（`a-z0-9:-`）；TS 键 SCREAMING_SNAKE |
 * | 粒度 | 标准 `VIEW` + `MANAGE`（MANAGE 含增删改与配置保存）；无全局 update |
 * | 特殊操作 | PUBLISH / KICKOUT / RESET_PASSWORD / ASSIGN_ROLE / STATUS / SIGN / RESEND / TEST |
 * | 顶级域 | merchant / channel / payment / **trade** / develop / device / iam / system |
 * | 通道相关 | 商户 `channel:merchant`；应用 `channel:app`；ISV `payment:isv`（均不按通道拆） |
 * | 使用 | `hasPermission(PermCodes....)` / `hasAnyPermission([...])` |
 */
export const PermCodes = {
  /** IAM 身份与访问 */
  Iam: {
    Menu: {
      VIEW: 'iam:menu:view',
      MANAGE: 'iam:menu:manage',
    },
    Role: {
      VIEW: 'iam:role:view',
      MANAGE: 'iam:role:manage',
    },
    User: {
      VIEW: 'iam:user:view',
      MANAGE: 'iam:user:manage',
      RESET_PASSWORD: 'iam:user:reset-password',
      ASSIGN_ROLE: 'iam:user:assign-role',
      STATUS: 'iam:user:status',
    },
    Online: {
      VIEW: 'iam:online:view',
      KICKOUT: 'iam:online:kickout',
    },
    /** 锁定用户(登录重试锁定监控) menuCode=iam:lock */
    Lock: {
      VIEW: 'iam:lock:view',
      UNLOCK: 'iam:lock:unlock',
    },
    Social: {
      VIEW: 'iam:social:view',
      MANAGE: 'iam:social:manage',
    },
  },

  /** 商户管理 */
  Merchant: {
    Info: {
      VIEW: 'merchant:info:view',
      MANAGE: 'merchant:info:manage',
    },
    Credential: {
      VIEW: 'merchant:credential:view',
      MANAGE: 'merchant:credential:manage',
    },
    App: {
      VIEW: 'merchant:app:view',
      MANAGE: 'merchant:app:manage',
    },
    AppRoute: {
      VIEW: 'merchant:app:route:view',
      MANAGE: 'merchant:app:route:manage',
    },
    /** 网关支付配置(码牌/聚合共用) menuCode=merchant:gateway-pay-config */
    GatewayPayConfig: {
      VIEW: 'merchant:gateway-pay-config:view',
      MANAGE: 'merchant:gateway-pay-config:manage',
    },
    GatewayCashier: {
      VIEW: 'merchant:gateway-cashier:view',
      MANAGE: 'merchant:gateway-cashier:manage',
    },
    /** 易支付协议配置 menuCode=merchant:easypay */
    EasyPay: {
      VIEW: 'merchant:easypay:view',
      MANAGE: 'merchant:easypay:manage',
    },
    /** 支付宝服务商代运营授权 menuCode=merchant:alipay-isv-auth */
    AlipayIsvAuth: {
      VIEW: 'merchant:alipay-isv-auth:view',
      MANAGE: 'merchant:alipay-isv-auth:manage',
    },
    Store: {
      VIEW: 'merchant:store:view',
      MANAGE: 'merchant:store:manage',
    },
    /** 商户终端 menuCode=merchant:terminal */
    Terminal: {
      VIEW: 'merchant:terminal:view',
      MANAGE: 'merchant:terminal:manage',
    },
    /** 商户用户(子账号) menuCode=merchant:user（运营端管理与商户端自助共用） */
    User: {
      VIEW: 'merchant:user:view',
      MANAGE: 'merchant:user:manage',
      ASSIGN_ROLE: 'merchant:user:assign-role',
      STATUS: 'merchant:user:status',
      RESET_PASSWORD: 'merchant:user:reset-password',
    },
    WxDomainVerify: {
      VIEW: 'merchant:wx-verify:view',
      MANAGE: 'merchant:wx-verify:manage',
    },
    /** 商户支付产品授权 menuCode=merchant:product-config */
    ProductConfig: {
      VIEW: 'merchant:product-config:view',
      MANAGE: 'merchant:product-config:manage',
    },
  },

  /** 渠道（通道商户 / 通道应用均统一码，不按通道拆） */
  Channel: {
    /** 通道商户 menuCode=channel:merchant */
    Merchant: {
      VIEW: 'channel:merchant:view',
      MANAGE: 'channel:merchant:manage',
    },
    /** 通道应用（直连 + 子商户应用等）menuCode=channel:app */
    App: {
      VIEW: 'channel:app:view',
      MANAGE: 'channel:app:manage',
    },
  },

  /** 支付平台（主数据 + 配置 + ISV） */
  Payment: {
    /** 服务商 ISV 配置（全通道共用）menuCode=payment:isv */
    Isv: {
      VIEW: 'payment:isv:view',
      MANAGE: 'payment:isv:manage',
    },
    Platform: {
      Product: {
        VIEW: 'payment:platform:product:view',
      },
      /** 支付渠道 */
      Provider: {
        VIEW: 'payment:platform:provider:view',
      },
      PayChannel: {
        VIEW: 'payment:platform:pay-channel:view',
      },
      Capability: {
        VIEW: 'payment:platform:capability:view',
      },
    },
    ProductConfig: {
      VIEW: 'payment:config:product-config:view',
      MANAGE: 'payment:config:product-config:manage',
    },
    Config: {
      WxDomainVerify: {
        VIEW: 'payment:config:wx-verify:view',
        MANAGE: 'payment:config:wx-verify:manage',
      },
      /** 移动端应用管理 menuCode=payment:config:mobile-app */
      MobileApp: {
        VIEW: 'payment:config:mobile-app:view',
        MANAGE: 'payment:config:mobile-app:manage',
      },
    },
    /** 微信开放应用主数据 menuCode=payment:wx:* */
    Wx: {
      /** 平台微信应用（侧栏「支付应用(微信)」） */
      PlatformApp: {
        VIEW: 'payment:wx:platform-app:view',
        MANAGE: 'payment:wx:platform-app:manage',
      },
      /** 商户微信应用 / 通道能力绑定 */
      MchApp: {
        VIEW: 'payment:wx:mch-app:view',
        MANAGE: 'payment:wx:mch-app:manage',
      },
    },
    /** 抖音开放应用主数据 menuCode=payment:douyin:* */
    Douyin: {
      /** 平台抖音应用（侧栏「支付应用(抖音)」） */
      PlatformApp: {
        VIEW: 'payment:douyin:platform-app:view',
        MANAGE: 'payment:douyin:platform-app:manage',
      },
      /** 商户抖音应用 / 通道能力绑定 */
      MchApp: {
        VIEW: 'payment:douyin:mch-app:view',
        MANAGE: 'payment:douyin:mch-app:manage',
      },
    },
    /** 支付风控 */
    Risk: {
      Blacklist: {
        VIEW: 'payment:risk:blacklist:view',
        MANAGE: 'payment:risk:blacklist:manage',
      },
      Hit: {
        VIEW: 'payment:risk:hit:view',
      },
      /** 支付安全配置(接口防重放+风控开关) menuCode=payment:risk:security */
      Security: {
        VIEW: 'payment:risk:security:view',
        MANAGE: 'payment:risk:security:manage',
      },
    },
  },

  /** 交易单据 */
  Trade: {
    Order: {
      VIEW: 'trade:order:view',
      MANAGE: 'trade:order:manage',
      EXPORT: 'trade:order:export',
    },
    Refund: {
      VIEW: 'trade:refund:view',
      MANAGE: 'trade:refund:manage',
      EXPORT: 'trade:refund:export',
    },
    Alloc: {
      VIEW: 'trade:alloc:view',
      MANAGE: 'trade:alloc:manage',
    },
    Transfer: {
      VIEW: 'trade:transfer:view',
      MANAGE: 'trade:transfer:manage',
    },
    Fund: {
      VIEW: 'trade:fund:view',
      MANAGE: 'trade:fund:manage',
      EXPORT: 'trade:fund:export',
    },
    GatewayOrder: {
      VIEW: 'trade:gateway-order:view',
      MANAGE: 'trade:gateway-order:manage',
      EXPORT: 'trade:gateway-order:export',
    },
    Notice: {
      VIEW: 'trade:mch-notice:view',
      MANAGE: 'trade:mch-notice:manage',
    },
    CallbackRecord: {
      VIEW: 'trade:callback-record:view',
    },
    AbnormalOrder: {
      VIEW: 'trade:abnormal-order:view',
      MANAGE: 'trade:abnormal-order:manage',
    },
    FundFlow: {
      VIEW: 'trade:fund-flow:view',
      EXPORT: 'trade:fund-flow:export',
    },
  },

  Develop: {
    Trade: {
      VIEW: 'develop:trade:view',
      SIGN: 'develop:trade:sign',
    },
    Sign: {
      VIEW: 'develop:sign:view',
    },
    Auth: {
      VIEW: 'develop:auth:view',
    },
    Gateway: {
      SIGN: 'develop:gateway:sign',
    },
  },

  Device: {
    QrCode: {
      VIEW: 'device:qrcode:view',
      MANAGE: 'device:qrcode:manage',
      EXPORT: 'device:qrcode:export',
    },
    // 虚拟设备(手机 APP 变云音箱/云打印, 收款播报+小票打印)
    Virtual: {
      VIEW: 'device:virtual:view',
      MANAGE: 'device:virtual:manage',
      EXPORT: 'device:virtual:export',
    },
  },

  System: {
    Dict: {
      VIEW: 'system:dict:view',
      MANAGE: 'system:dict:manage',
    },
    Log: {
      Login: {
        VIEW: 'system:log:login:view',
        MANAGE: 'system:log:login:manage',
      },
      Operate: {
        VIEW: 'system:log:operate:view',
        MANAGE: 'system:log:operate:manage',
      },
      Unipay: {
        VIEW: 'system:log:unipay:view',
        MANAGE: 'system:log:unipay:manage',
      },
    },
    Notify: {
      VIEW: 'system:notify:notice:view',
      MANAGE: 'system:notify:notice:manage',
      PUBLISH: 'system:notify:notice:publish',
    },
    /** 已发消息: 运营手工定向发送的站内消息台账 menuCode=system:notify:message */
    NotifyMessage: {
      VIEW: 'system:notify:message:view',
      MANAGE: 'system:notify:message:manage',
    },
    MailRecord: {
      VIEW: 'system:notify:mail-record:view',
      MANAGE: 'system:notify:mail-record:manage',
      RESEND: 'system:notify:mail-record:resend',
    },
    MailTemplate: {
      VIEW: 'system:notify:mail-template:view',
      MANAGE: 'system:notify:mail-template:manage',
      TEST: 'system:notify:mail-template:test',
    },
    File: {
      VIEW: 'system:file:view',
    },
    PlatformConfig: {
      VIEW: 'system:platform-config:view',
      MANAGE: 'system:platform-config:manage',
      TEST: 'system:platform-config:test',
    },
    OssConfig: {
      VIEW: 'system:oss-config:view',
      MANAGE: 'system:oss-config:manage',
    },
    /** AI 模型配置: 平台配置页 AI 页签 menuCode=system:ai-config */
    AiConfig: {
      VIEW: 'system:ai-config:view',
      MANAGE: 'system:ai-config:manage',
    },
    SecurityConfig: {
      VIEW: 'system:security-config:view',
      MANAGE: 'system:security-config:manage',
    },
    Protocol: {
      VIEW: 'system:protocol:view',
      MANAGE: 'system:protocol:manage',
      PUBLISH: 'system:protocol:publish',
    },
    /** 敏感词词库 */
    SensitiveWord: {
      VIEW: 'system:sensitive-word:view',
      MANAGE: 'system:sensitive-word:manage',
    },
    /** 敏感词命中记录 */
    SensitiveWordHit: {
      VIEW: 'system:sensitive-word-hit:view',
    },
  },

  /** 扩展插件 */
  Plugin: {
    /** 易支付订单(扩展插件) menuCode=plugin:easypay-order */
    EasyPayOrder: {
      VIEW: 'plugin:easypay-order:view',
      MANAGE: 'plugin:easypay-order:manage',
    },
    /** 易支付退款订单(扩展插件) menuCode=plugin:easypay-refund */
    EasyPayRefund: {
      VIEW: 'plugin:easypay-refund:view',
      MANAGE: 'plugin:easypay-refund:manage',
    },
    /** AI 助手: 顶栏入口按钮 menuCode=plugin:ai */
    Ai: {
      VIEW: 'plugin:ai:view',
    },
  },
} as const;
