import type { RouteRecordRaw } from 'vue-router';

import { LOGIN_PATH } from '@vben/constants';

/**
 * 首页路径常量
 * 不直接读 preferences.app.defaultHomePath：Vben 偏好合并用 defu（缓存优先），
 * 历史缓存中的旧值会覆盖代码默认值，导致根路由 redirect 与登录回跳指向错误页面
 */
export const HOME_PATH = '/workspace';

/** 强制改密页路径（初始密码/密码过期时登录后跳转, coreRoute 直接放行不依赖动态菜单） */
export const FORCE_CHANGE_PASSWORD_PATH = '/account/force-change-password';

const BasicLayout = () => import('#/layouts/basic.vue');
const AuthPageLayout = () => import('#/layouts/auth.vue');
/** 全局404页面 */
const fallbackNotFoundRoute: RouteRecordRaw = {
  component: () => import('#/views/_core/fallback/not-found.vue'),
  meta: {
    hideInBreadcrumb: true,
    hideInMenu: true,
    hideInTab: true,
    title: '404',
  },
  name: 'FallbackNotFound',
  path: '/:path(.*)*',
};

/** 个人设置路由（需要登录，独立于 coreRoutes） */
const profileRoute: RouteRecordRaw = {
  name: 'Profile',
  path: 'profile',
  component: () => import('#/views/profile/index.vue'),
  meta: {
    // 个人设置
    title: 'page.auth.profile',
    hideInMenu: true,
    hideInBreadcrumb: true,
    activePath: '/profile',
  },
};

/** 第三方绑定回调（独立路由，弹窗模式，不使用 AuthPageLayout） */
const socialBindCallbackRoute: RouteRecordRaw = {
  name: 'SocialBindCallback',
  path: '/auth/social-bind-callback/:source?',
  component: () => import('#/views/_core/authentication/social-bind-callback.vue'),
  meta: {
    title: 'page.auth.oauthCallback',
    hideInMenu: true,
    hideInBreadcrumb: true,
    hideInTab: true,
  },
};

/** 协议展示页（独立全屏路由，不走 AuthPageLayout，免登录预览协议正文） */
const agreementTermsRoute: RouteRecordRaw = {
  name: 'AgreementTerms',
  path: '/auth/agreement/terms',
  component: () => import('#/views/_core/authentication/agreement-terms.vue'),
  meta: {
    // 用户协议
    title: 'authentication.termsTitle',
    hideInMenu: true,
  },
};

/** 隐私政策展示页（独立全屏路由，不走 AuthPageLayout，免登录预览协议正文） */
const agreementPrivacyRoute: RouteRecordRaw = {
  name: 'AgreementPrivacy',
  path: '/auth/agreement/privacy',
  component: () => import('#/views/_core/authentication/agreement-privacy.vue'),
  meta: {
    // 隐私政策
    title: 'authentication.privacyTitle',
    hideInMenu: true,
  },
};

// 服务不可用提示页（后端不可用时的兜底，独立全屏，不走权限拦截）
const serviceUnavailableRoute: RouteRecordRaw = {
  name: 'ServiceUnavailable',
  path: '/service-unavailable',
  component: () => import('#/views/_core/fallback/offline.vue'),
  meta: {
    // 服务不可用
    title: 'ui.fallback.offlineError',
    hideInMenu: true,
    hideInBreadcrumb: true,
    hideInTab: true,
  },
};

/** 强制改密页（初始密码/密码过期, 独立全屏不依赖动态菜单与 BasicLayout） */
const forceChangePasswordRoute: RouteRecordRaw = {
  name: 'ForceChangePassword',
  path: FORCE_CHANGE_PASSWORD_PATH,
  component: () => import('#/views/_core/authentication/force-change-password.vue'),
  meta: {
    // 强制修改密码
    title: '_core.authentication.forceChangePassword.title',
    hideInMenu: true,
    hideInBreadcrumb: true,
    hideInTab: true,
  },
};

/** 基本路由，这些路由是必须存在的 */
const coreRoutes: RouteRecordRaw[] = [
  /**
   * 根路由
   * 使用基础布局，作为所有页面的父级容器，子级就不必配置BasicLayout。
   * 此路由必须存在，且不应修改
   */
  {
    component: BasicLayout,
    meta: {
      hideInBreadcrumb: true,
      title: 'Root',
    },
    name: 'Root',
    path: '/',
    redirect: HOME_PATH,
    children: [],
  },
  {
    component: AuthPageLayout,
    meta: {
      hideInTab: true,
      title: 'Authentication',
    },
    name: 'Authentication',
    path: '/auth',
    redirect: LOGIN_PATH,
    children: [
      {
        name: 'Login',
        path: 'login',
        component: () => import('#/views/_core/authentication/login.vue'),
        meta: {
          // 登录
          title: 'page.auth.login',
        },
      },
      {
        name: 'ForgetPassword',
        path: 'forget-password',
        component: () => import('#/views/_core/authentication/forget-password.vue'),
        meta: {
          // 忘记密码(邮箱验证码找回)
          title: 'page.auth.forgetPassword',
          hideInMenu: true,
          hideInBreadcrumb: true,
          hideInTab: true,
        },
      },
      {
        name: 'QrCodeLogin',
        path: 'qrcode-login',
        component: () => import('#/views/_core/authentication/qrcode-login.vue'),
        meta: {
          // 二维码登录
          title: 'page.auth.qrcodeLogin',
        },
      },
      {
        name: 'OauthCallback',
        // source 为路径参数, 用于回调页识别平台; 可选以兼容无 source 的旧地址
        path: 'oauth-callback/:source?',
        component: () => import('#/views/_core/authentication/oauth-callback.vue'),
        meta: {
          // 第三方登录回调
          title: 'page.auth.oauthCallback',
          hideInMenu: true,
        },
      },
    ],
  },
  // 第三方绑定回调（独立路由，弹窗模式）
  socialBindCallbackRoute,
  // 协议展示页（独立全屏路由，不走 AuthPageLayout）
  agreementTermsRoute,
  agreementPrivacyRoute,
  // 服务不可用提示页（后端不可用兜底，独立全屏，不走权限拦截）
  serviceUnavailableRoute,
  // 强制改密页（初始密码/密码过期, 独立全屏）
  forceChangePasswordRoute,
];

/** 通知中心路由（需要登录，从铃铛"查看全部"进入，无菜单） */
const notifyCenterRoute: RouteRecordRaw = {
  name: 'NotifyCenter',
  path: 'notify/center',
  component: () => import('#/views/system/notify/center/NotifyCenter.vue'),
  meta: {
    // 通知中心
    title: 'system.notify.centerTitle',
    hideInMenu: true,
    hideInBreadcrumb: true,
    activePath: '/notify/center',
  },
};

/** 门店工作台路由（需要登录，从门店管理卡片墙「进入工作台」进入，无菜单种子，前端静态注册） */
const storeWorkbenchRoute: RouteRecordRaw = {
  name: 'MchStoreWorkbench',
  path: 'mch/store/manage',
  component: () => import('#/views/payment/merchant/store/workbench/StoreWorkbench.vue'),
  meta: {
    // 门店工作台(隐藏子页, 侧栏高亮回落到门店管理, 与门店卡片墙同高亮链)
    title: 'payment.merchant.store.workbench.title',
    hideInMenu: true,
    hideInBreadcrumb: true,
    activePath: '/mch/store',
  },
};

/**
 * 支付详情路由（需要登录，按入口分三条：普通订单/网关订单/支付交易各一条，共用同一组件，无菜单种子，前端静态注册）
 *
 * fullPathKey: false 让页签按 path 记账: 切 ?tab= 不新开页签、不整页重挂。
 */
const payOrderDetailRoute: RouteRecordRaw = {
  name: 'MchPayOrderDetail',
  path: 'trade/order/detail',
  component: () => import('#/views/payment/order/detail/PayOrderDetail.vue'),
  meta: {
    // 支付详情(普通订单入口, 隐藏子页, 侧栏高亮回落到普通订单)
    title: 'menu.trade.payDetail',
    hideInMenu: true,
    fullPathKey: false,
    activePath: '/trade/pay-order/normal',
    // 面包屑链: 静态隐藏子页挂在 Root 下, matched 缺失菜单层级, 按菜单树手工补全(交易订单>支付订单>普通订单>支付详情)
    customBreadcrumb: [
      { path: '/trade', title: 'menu.trade' },
      { path: '/trade/pay-order', title: 'menu.trade.payOrder' },
      { path: '/trade/pay-order/normal', title: 'menu.trade.normalPay' },
      { path: '/trade/order/detail', title: 'menu.trade.payDetail' },
    ],
  },
};

/** 支付详情·网关订单入口（同一组件, 侧栏高亮回落到网关订单） */
const gatewayPayOrderDetailRoute: RouteRecordRaw = {
  name: 'MchGatewayPayOrderDetail',
  path: 'trade/pay-order/gateway/detail',
  component: () => import('#/views/payment/order/detail/PayOrderDetail.vue'),
  meta: {
    // 支付详情(网关订单入口, 隐藏子页, 侧栏高亮回落到网关订单)
    title: 'menu.trade.payDetail',
    hideInMenu: true,
    fullPathKey: false,
    activePath: '/trade/pay-order/gateway',
    // 面包屑链: 同上, 按菜单树补全(交易订单>支付订单>网关订单>支付详情)
    customBreadcrumb: [
      { path: '/trade', title: 'menu.trade' },
      { path: '/trade/pay-order', title: 'menu.trade.payOrder' },
      { path: '/trade/pay-order/gateway', title: 'menu.trade.gatewayOrder' },
      { path: '/trade/pay-order/gateway/detail', title: 'menu.trade.payDetail' },
    ],
  },
};

/** 支付详情·支付交易入口（同一组件, 侧栏高亮回落到支付交易） */
const payTradeDetailRoute: RouteRecordRaw = {
  name: 'MchPayTradeDetail',
  path: 'trade/pay-trade/detail',
  component: () => import('#/views/payment/order/detail/PayOrderDetail.vue'),
  meta: {
    // 支付详情(支付交易入口, 隐藏子页, 侧栏高亮回落到支付交易)
    title: 'menu.trade.payDetail',
    hideInMenu: true,
    fullPathKey: false,
    activePath: '/trade/pay-trade',
    // 面包屑链: 同上, 按菜单树补全(交易订单>支付交易>支付详情)
    customBreadcrumb: [
      { path: '/trade', title: 'menu.trade' },
      { path: '/trade/pay-trade', title: 'menu.trade.payTrade' },
      { path: '/trade/pay-trade/detail', title: 'menu.trade.payDetail' },
    ],
  },
};

/** 退款详情路由（需要登录，从退款订单列表「详情」进入，无菜单种子，前端静态注册） */
const refundOrderDetailRoute: RouteRecordRaw = {
  name: 'MchRefundOrderDetail',
  path: 'trade/refund-order/detail',
  component: () => import('#/views/payment/order/detail/RefundOrderDetail.vue'),
  meta: {
    // 退款详情(隐藏子页, 侧栏高亮回落到退款订单)
    title: 'menu.trade.refundDetail',
    hideInMenu: true,
    fullPathKey: false,
    activePath: '/trade/refund-order',
    // 面包屑链: 同上, 按菜单树补全(交易订单>退款订单>退款详情)
    customBreadcrumb: [
      { path: '/trade', title: 'menu.trade' },
      { path: '/trade/refund-order', title: 'menu.trade.refundOrder' },
      { path: '/trade/refund-order/detail', title: 'menu.trade.refundDetail' },
    ],
  },
};

/** 投诉详情路由（静态隐藏子页，投诉工单列表/通道商户工作台/支付详情投诉区块跳转进入，无菜单种子） */
const complaintDetailRoute: RouteRecordRaw = {
  name: 'MchComplaintDetail',
  path: 'trade/complaint/detail',
  component: () => import('#/views/payment/order/complaint/ComplaintDetail.vue'),
  meta: {
    // 投诉详情(隐藏子页, 侧栏高亮回落到投诉工单列表; 按 query.id 逐单展示, 单页签内切换不裂页签)
    title: 'payment.order.complaint.detail',
    hideInMenu: true,
    fullPathKey: false,
    activePath: '/trade/complaint',
    // 面包屑链: 静态隐藏子页挂在 Root 下, matched 缺失菜单层级, 按菜单树手工补全(投诉与异常>投诉工单>投诉详情)
    customBreadcrumb: [
      { path: '/trade/complaints', title: 'menu.complaint' },
      { path: '/trade/complaint', title: 'menu.complaint.ticket' },
      { path: '/trade/complaint/detail', title: 'payment.order.complaint.detail' },
    ],
  },
};

export {
  complaintDetailRoute,
  coreRoutes,
  fallbackNotFoundRoute,
  gatewayPayOrderDetailRoute,
  notifyCenterRoute,
  payOrderDetailRoute,
  payTradeDetailRoute,
  profileRoute,
  refundOrderDetailRoute,
  socialBindCallbackRoute,
  storeWorkbenchRoute,
};
