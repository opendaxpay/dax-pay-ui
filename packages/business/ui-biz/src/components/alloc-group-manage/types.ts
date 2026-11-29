import type { BaseEntity, ChannelMchOption, MchEntity, PageResult } from '../../types/web';
import type { AllocReceiverOptionLoader } from '../alloc-receiver-select';
import type { MerchantOptionLoader } from '../merchant-select';

/**
 * 分账组可选通道商户(在通用通道商户选项上补归属商户号)
 *
 * 运营端需要由选中的通道商户反解所属商户; open 的 [ChannelMchOption] 无 mchNo 字段,
 * 本组件在适配器返回时补齐, 供查询筛选与新建表单回显归属商户。
 */
export interface AllocChannelMchOption extends ChannelMchOption {
  /** 归属商户号(通道商户结果带出) */
  mchNo?: string;
}

/**
 * 通道上下文(通道商户工作台子页传入, 公共页不传)
 *
 * 仅用于页头身份标识与服务商能力提示; 分账组本身是通道无关模型,
 * 组归属仍以 channelMchNo 为准。
 */
export interface AllocGroupChannelContext {
  /** 该产品是否支持发起分账(服务商产品只可预配置组, 为 false) */
  allocSupported: boolean;
  /** 通道编码(wechat/alipay/douyin/mock), 用于页头配色与图标字 */
  channel: string;
}

/** 分账组查询参数 */
export interface AllocGroupQueryParam {
  /** 通道商户号 */
  channelMchNo?: string;
  /** 关键字: 组名称/组号模糊匹配 */
  keyword?: string;
  /** 所属商户号(运营端筛选) */
  mchNo?: string;
  /** 页码(后端 pageNo 口径) */
  pageNo?: number;
  /** 每页条数(后端 pageSize 口径) */
  pageSize?: number;
}

/** 分账组结果(列表行) */
export interface AllocGroupResult extends MchEntity {
  /** 分账组号 */
  groupNo?: string;
  /** 成员数 */
  memberCount?: number;
  /** 组名称 */
  name?: string;
  /** 成员比例合计(万分比, 10000 = 100%) */
  totalRatio?: number;
  /** 更新时间 */
  updateTime?: string;
}

/** 分账组成员结果 */
export interface AllocGroupMemberResult extends BaseEntity {
  /** 接收方实时绑定状态(bound/unbound/fail) */
  bindStatus?: string;
  /** 接收方绑定的通道应用 appId */
  channelAppId?: string;
  /** 所属分账组号 */
  groupNo?: string;
  /** 分账比例(万分比, 10000 = 100%) */
  ratio?: number;
  /** 接收方账号 */
  receiverAccount?: string;
  /** 接收方名称 */
  receiverName?: string;
  /** 接收方档案主键 */
  receiverRefId?: string;
  /** 接收方类型(MERCHANT_ID/PERSONAL_OPENID/PERSONAL_SUB_OPENID/USER_ID/LOGIN_NAME) */
  receiverType?: string;
}

/** 分账组详情(含成员) */
export interface AllocGroupDetailResult extends AllocGroupResult {
  /** 成员列表 */
  members?: AllocGroupMemberResult[];
}

/** 分账组新建参数 */
export interface AllocGroupCreateParam {
  /** 通道商户号(归属, 创建后不可改) */
  channelMchNo: string;
  /** 组名称 */
  name: string;
}

/** 分账组编辑参数(仅名称可改, 归属不可改) */
export interface AllocGroupUpdateParam {
  /** 主键 */
  id: string;
  /** 组名称 */
  name: string;
}

/** 分账组成员项参数(建组与成员全量保存共用) */
export interface AllocGroupMemberItemParam {
  /** 分账比例(万分比, 0~10000) */
  ratio: number;
  /** 接收方档案主键 */
  receiverRefId: string;
}

/** 分账组新建并配置成员参数(成员可空, 建组与成员同一事务) */
export interface AllocGroupCreateWithMembersParam {
  /** 通道商户号(归属, 创建后不可改) */
  channelMchNo: string;
  /** 组成员(可空, 空数组等价建空组) */
  members?: AllocGroupMemberItemParam[];
  /** 组名称 */
  name: string;
}

/** 分账组成员全量保存参数(空数组=清空) */
export interface AllocGroupMembersSaveParam {
  /** 分账组主键 */
  id: string;
  /** 组成员(全量覆盖) */
  members: AllocGroupMemberItemParam[];
}

/** 分账组新建结果 */
export interface AllocGroupCreateResult {
  /** 分账组号 */
  groupNo?: string;
  /** 分账组主键 */
  id?: string;
}

/** 分账组成员新增参数 */
export interface AllocGroupMemberAddParam {
  /** 所属分账组号 */
  groupNo: string;
  /** 分账比例(万分比, 0~10000) */
  ratio: number;
  /** 接收方档案主键 */
  receiverRefId: string;
}

/** 分账组成员比例修改参数 */
export interface AllocGroupMemberUpdateParam {
  /** 成员主键 */
  id: string;
  /** 分账比例(万分比, 0~10000) */
  ratio: number;
}

/**
 * 分账组接口适配器
 *
 * 由各端注入(运营端 /admin/alloc-group/*, 商户端 /mch/alloc-group/*), 共享组件只负责交互与展示;
 * 各方法返回已解包的业务数据(不是 axios 响应体), 便于组件内直接消费。
 */
export interface AllocGroupApiAdapter {
  /** 新建分账组 */
  create: (data: AllocGroupCreateParam) => Promise<void>;
  /** 新建分账组并同时配置成员(成员可空, 建组与成员同一事务) */
  createWithMembers: (data: AllocGroupCreateWithMembersParam) => Promise<AllocGroupCreateResult | undefined>;
  /** 查询详情(含成员列表) */
  getById: (id: string) => Promise<AllocGroupDetailResult | undefined>;
  /** 通道商户下拉(仅保留支持分账的产品, 组件内再按 fixedProducts 收窄到本通道产品) */
  loadChannelMchOptions: (mchNo?: string) => Promise<AllocChannelMchOption[]>;
  /** 已报备接收方下拉加载器(成员维护用, 按通道商户的产品分派端点) */
  loadReceiverOptions: AllocReceiverOptionLoader;
  /** 添加成员 */
  memberAdd: (data: AllocGroupMemberAddParam) => Promise<void>;
  /** 组成员列表 */
  memberList: (groupNo: string) => Promise<AllocGroupMemberResult[]>;
  /** 移除成员 */
  memberRemove: (id: string) => Promise<void>;
  /** 组成员全量保存(空数组=清空, 后端会重建成员主键) */
  membersSave: (data: AllocGroupMembersSaveParam) => Promise<void>;
  /** 修改成员比例 */
  memberUpdate: (data: AllocGroupMemberUpdateParam) => Promise<void>;
  /** 商户下拉加载器(运营端查询条件与新建表单使用; 商户端不传) */
  merchantLoader?: MerchantOptionLoader;
  /** 分页查询 */
  page: (params: AllocGroupQueryParam) => Promise<PageResult<AllocGroupResult>>;
  /** 删除分账组 */
  remove: (id: string) => Promise<void>;
  /** 修改组名称 */
  update: (data: AllocGroupUpdateParam) => Promise<void>;
}
