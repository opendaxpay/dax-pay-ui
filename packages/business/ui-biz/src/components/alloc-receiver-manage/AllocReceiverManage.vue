<script lang="ts" setup>
  import type { MenuProps } from 'antdv-next';
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import type {
    AllocChannelContext,
    AllocReceiverApiAdapter,
    AllocReceiverAppOption,
    AllocReceiverBindParam,
    AllocReceiverChannelOption,
    AllocReceiverCreateParam,
    AllocReceiverResult,
    AllocReceiverScanAuthParam,
    AllocReceiverScanAuthUrlResult,
  } from './types';

  import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';

  import { IconifyIcon } from '@vben/icons';
  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { useIntervalFn } from '@vueuse/core';

  import { productI18nMap } from '../../enums/payment/productEnum';
  import { useContextScope } from '../../hooks/use-context-scope';
  import { useActionColumnWidth } from '../../hooks/useActionColumnWidth';
  import { useMessage } from '../../hooks/useMessage';
  import { ChannelMerchantSelect } from '../channel';
  import { ContextScopeAlert } from '../context-scope-alert';
  import { MerchantSelect } from '../merchant-select';
  import { PageTitleBar } from '../page-title-bar';
  import { QrCode } from '../qrcode';

  defineOptions({ name: 'AllocReceiverManage' });

  /**
   * 分账接收方管理(两端共用主体)
   *
   * 接收方档案归属单个通道商户(接收方只能在通道商户下报备, 跨通道商户不可复用),
   * 因此通道商户是查询前置条件: 分页端点按所选通道商户的支付产品分派(/admin|mch/{通道}/{直连|服务商}-alloc-receiver)。
   * 从通道商户工作台带 channelMchNo/mchNo 跳入时按上下文作用域锁定对应筛选(菜单直连时手工选择);
   * 新增即绑定(通道侧失败也保留记录), 支持重新绑定/解绑/删除/别名, 个人类型支持扫码授权获取账号。
   */
  const props = withDefaults(
    defineProps<{
      /** 接收方接口适配器(各端注入) */
      adapter: AllocReceiverApiAdapter;
      /**
       * 无历史时的返回兜底路径(通道子页壳页传入通道商户列表路由)
       *
       * 有历史时直接回来源页(工作台/列表); 直接打开子页 URL 无历史时跳到该列表页。
       */
      backPath?: string;
      /**
       * 通道上下文(通道商户工作台子页传入; 公共页不传)
       *
       * 传入后页头展示通道身份与能力标签, 并隐藏已锁定的商户/通道商户筛选;
       * 产品仍按 fixedProduct(s) 或选中通道商户反解, 不在此重复。
       */
      channelContext?: AllocChannelContext;
      /** 固定通道商户(通道子页可直接锁死; 未传时由 URL 上下文带入锁定) */
      fixedChannelMchNo?: string;
      /** 固定支付产品(通道子页注入; 等价固定产品范围的单项写法) */
      fixedProduct?: string;
      /**
       * 固定支付产品范围(通道子页注入)
       *
       * 单项时产品直接取该值, 不再依赖选中的通道商户反解; 多项(mock 的 mock_pay/mock_isv 共用子页)时
       * 仍按选中通道商户反解; 不传保持跨通道总览(共享页行为不变)。通道商户候选同步按此收窄。
       */
      fixedProducts?: string[];
      /** 只读模式(无维护权限): 隐藏新增/重新绑定/解绑/删除/别名, 仅保留查询与查看 */
      readonly?: boolean;
      /** 本页路由 path(上下文作用域按页签门控) */
      routePath?: string | string[];
      /** 是否展示商户筛选(运营端 true, 商户端登录态已限定商户) */
      showMerchant?: boolean;
    }>(),
    {
      backPath: undefined,
      channelContext: undefined,
      fixedChannelMchNo: '',
      fixedProduct: '',
      fixedProducts: () => [],
      readonly: false,
      routePath: undefined,
      showMerchant: false,
    },
  );

  /** 分账关系类型(不含服务商保留值) */
  const RELATION_TYPES = [
    'store',
    'staff',
    'store_owner',
    'partner',
    'headquarter',
    'brand',
    'distributor',
    'user',
    'supplier',
    'custom',
  ];

  /** 绑定状态可选项 */
  const STATUS_OPTIONS = ['bound', 'unbound', 'fail'];

  /** 绑定状态 → tag 颜色 */
  const STATUS_COLOR: Record<string, string> = {
    bound: 'success',
    fail: 'error',
    unbound: 'default',
  };

  /** 全量拉取的单页条数(page 端点不支持关键字, 按通道商户全量拉取后本地过滤/分页) */
  const FETCH_PAGE_SIZE = 200;
  /** 全量拉取的页数上限(单通道商户接收方量级小, 兜底防异常) */
  const MAX_FETCH_PAGES = 10;

  /** 认证状态(与转账扫码/授权调试页一致) */
  const AuthStatus = {
    WAITING: 'waiting',
    SUCCESS: 'success',
    NOT_EXIST: 'not_exist',
  } as const;

  const { confirm, message } = useMessage();
  const route = useRoute();
  const router = useRouter();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  const actionColumnWidth = useActionColumnWidth(props.readonly ? 110 : 220);

  const loading = ref(false);
  const actionLoading = ref(false);
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();

  const queryForm = ref<Record<string, any>>({});
  const pageConfig = ref({ currentPage: 1, pageSize: 10, total: 0 });
  /** 全量接收方记录(本地过滤与本地分页的数据源) */
  const records = ref<AllocReceiverResult[]>([]);
  /** 已生效的查询条件: 通道商户(决定端点产品)、关键字、接收方类型、绑定状态 */
  const appliedChannelMchNo = ref('');
  const appliedKeyword = ref('');
  const appliedReceiverType = ref('');
  const appliedStatus = ref('');
  /** 列表请求序号(作废在途响应) */
  let loadSeq = 0;

  /** 通道商户候选(查询筛选与产品解析共用) */
  const channelMchOptions = ref<AllocReceiverChannelOption[]>([]);
  const channelMchLoading = ref(false);

  // 上下文作用域: URL 带 mchNo/channelMchNo 进入时锁定(通道商户工作台磁贴), 下级筛选保持可选;
  // 菜单直连(无上下文参数)保持手工选择; 页内不改 URL, 退出走 exitScope 新开页签
  const scope = useContextScope({
    routePath: props.routePath,
    entryKeys: ['mchNo', 'channelMchNo'],
    labelKey: 'channelMchNo',
    // 通道商户名由候选接口解析(分账子页的 URL 不带名称), 解析失败回落编号
    resolveName: {
      channelMchNo: async (value, values) => {
        const list = await props.adapter.loadChannelMchOptions(values.mchNo || undefined);
        return list.find((option) => option.channelMchNo === value)?.channelMerchantName ?? undefined;
      },
    },
    queryForm,
    resolveMerchant: props.adapter.merchantLoader
      ? async (mchNo: string) => {
          const result = await props.adapter.merchantLoader!({ keyword: mchNo });
          const item = (result.records ?? []).find((option) => option.mchNo === mchNo);
          return item ? { mchName: item.mchName } : undefined;
        }
      : undefined,
    reload: () => {
      // 通道商户变化由下方 watch 负责重查, 这里只处理同通道商户下的上下文重入
      const next = queryForm.value.channelMchNo ? String(queryForm.value.channelMchNo) : '';
      if (next === appliedChannelMchNo.value) {
        pageConfig.value.currentPage = 1;
        loadRecords();
      }
    },
  });
  // 作用域状态取成顶层绑定: ComputedRef 嵌在普通对象上不会被模板自动解包; 行为方法统一经 scope 调用
  const { active } = scope;

  /** 锁定的商户号(上下文带入; 新增时归属与查询保持一致) */
  const lockedMchNo = computed(() => scope.lockedValues.value.mchNo ?? '');
  /** 锁定的通道商户号(固定 prop 优先, 其次上下文带入) */
  const lockedChannelMchNo = computed(
    () => props.fixedChannelMchNo || scope.lockedValues.value.channelMchNo || '',
  );

  /** 商户选择器加载器(运营端必传; 商户端不展示商户字段, 兜底空集合避免绑定 undefined) */
  const merchantLoader = computed(
    () => props.adapter.merchantLoader ?? (() => Promise.resolve({ records: [], total: 0 })),
  );

  /** 上下文提示条文案(自行拼接主体, 通道商户不在公共作用域词条内) */
  const scopeAlertText = computed(() => {
    const parts: string[] = [];
    if (lockedMchNo.value) {
      parts.push(
        $t('payment.allocReceiver.contextScope.mchSegment', {
          value: scope.merchantName.value || lockedMchNo.value,
        }),
      );
    }
    if (lockedChannelMchNo.value) {
      const name = channelMchOptions.value.find(
        (option) => option.channelMchNo === lockedChannelMchNo.value,
      )?.channelMerchantName;
      parts.push(
        $t('payment.allocReceiver.contextScope.channelMchSegment', {
          value: name || lockedChannelMchNo.value,
        }),
      );
    }
    return $t('payment.allocReceiver.contextScope.alert', { scope: parts.join(' ') });
  });

  /** 固定产品范围(fixedProduct 单项写法与 fixedProducts 合并去重) */
  const fixedProductList = computed(() => {
    const list = [...props.fixedProducts];
    if (props.fixedProduct && !list.includes(props.fixedProduct)) {
      list.push(props.fixedProduct);
    }
    return list;
  });

  /** 通道商户候选是否落在本页固定产品范围内(未传固定产品时全量保留) */
  function matchFixedProduct(option: AllocReceiverChannelOption): boolean {
    if (fixedProductList.value.length === 0) {
      return true;
    }
    return fixedProductList.value.includes(option.product ?? '');
  }

  /** 固定单产品(通道子页只固定一个产品时直接决定产品, 多项时留空走通道商户反解) */
  const fixedProductCode = computed(() =>
    fixedProductList.value.length === 1 ? (fixedProductList.value[0] ?? '') : '',
  );

  /** 已生效的通道商户候选 */
  const appliedChannelOption = computed(() =>
    channelMchOptions.value.find((option) => option.channelMchNo === appliedChannelMchNo.value),
  );

  /** 当前支付产品(固定单产品优先, 否则由选中的通道商户反解, 未选中时为空) */
  const product = computed(() => fixedProductCode.value || appliedChannelOption.value?.product || '');

  /** 当前产品的接收方配置(未匹配时为 undefined, 列表/新增按不可用处理) */
  const config = computed(() => (product.value ? props.adapter.productConfig[product.value] : undefined));

  /** 是否通道商户工作台子页(页头返回与筛选收敛只在子页生效, 公共页保持原样) */
  const channelScoped = computed(() => !!props.channelContext);

  /** 通道子页标题(菜单 i18n_key 在路由 meta.title, 渲染层二次翻译; 已是文案时直接使用) */
  const channelPageTitle = computed(() => {
    const title = route.meta?.title;
    if (typeof title !== 'string' || !title) {
      return '';
    }
    return title.includes('.') ? $t(title) : title;
  });

  /** 通道商户展示名(候选未加载到时回退通道商户号) */
  const channelMchName = computed(() => {
    const option = channelMchOptions.value.find(
      (item) => item.channelMchNo === lockedChannelMchNo.value,
    );
    return option?.channelMerchantName || lockedChannelMchNo.value;
  });

  /**
   * 返回上级页
   *
   * 来源可能是通道商户工作台, 也可能是分账接收方列表; 有历史时回来源页(工作台路由要求通道商户主键 id,
   * 子页 URL 不带 id, 直接拼工作台路由会报「缺少通道商户编号」); 无历史(直接打开子页)时回通道商户列表兜底。
   */
  function handleBack() {
    if (!props.backPath) {
      return;
    }
    if (window.history.length > 1) {
      router.back();
      return;
    }
    const query: Record<string, string> = {};
    if (lockedMchNo.value) {
      query.mchNo = lockedMchNo.value;
    }
    router.push({ path: props.backPath, query });
  }

  /** 已锁定的筛选器隐藏(通道子页从工作台带参进入时); 无锁定值时保留筛选器供手工选择 */
  const hideMerchantFilter = computed(() => channelScoped.value && !!lockedMchNo.value);
  const hideChannelMchFilter = computed(() => channelScoped.value && !!lockedChannelMchNo.value);

  /** 生效的商户号: 上下文锁定 > 页内商户筛选 > 通道商户归属(运营端创建/扫码需要) */
  const effectiveMchNo = computed(() => {
    if (lockedMchNo.value) {
      return lockedMchNo.value;
    }
    const formMchNo = queryForm.value.mchNo ? String(queryForm.value.mchNo) : '';
    if (formMchNo) {
      return formMchNo;
    }
    return appliedChannelOption.value?.mchNo ?? '';
  });

  /** 新增/重绑表单的应用下拉 */
  const appOptions = ref<AllocReceiverAppOption[]>([]);
  const spAppOptions = ref<AllocReceiverAppOption[]>([]);
  const subAppOptions = ref<AllocReceiverAppOption[]>([]);
  const appLoading = ref(false);

  /** 新增表单 */
  const formVisible = ref(false);
  const formSaving = ref(false);
  const formRef = ref();
  const formData = reactive({
    receiverType: '',
    receiverAccount: '',
    receiverName: '',
    alias: '',
    relationType: '',
    customRelation: '',
    channelAppId: '',
    spAppId: '',
    subAppId: '',
    appRefId: '',
  });

  /** 重绑弹窗(预填落库应用, 可更换) */
  const bindVisible = ref(false);
  const bindRow = ref<AllocReceiverResult>();
  const bindFormRef = ref();
  const bindForm = reactive({
    channelAppId: '',
    spAppId: '',
    subAppId: '',
    appRefId: '',
  });

  /** 别名弹窗(纯本地备注, 任意绑定状态均可修改) */
  const aliasVisible = ref(false);
  const aliasSaving = ref(false);
  const aliasValue = ref('');
  const aliasRow = ref<AllocReceiverResult>();

  /** 查看详情弹窗(完整展示账号/应用/失败原因, 补偿列表列宽截断) */
  const viewVisible = ref(false);
  const viewRow = ref<AllocReceiverResult>();

  /** 扫码获取接收方账号(弹窗 + 授权链接 + queryCode 轮询, 复用认证域 OAuth 机制) */
  const scanVisible = ref(false);
  const scanAuthUrl = ref<AllocReceiverScanAuthUrlResult>({});
  /** 授权链接生成中(按钮 loading, 生成成功后才开弹窗) */
  const scanGenerating = ref(false);

  /** 接收方类型文案(产品级覆盖: mock 的 USER_ID 不是支付宝账号) */
  function typeText(code?: string): string {
    if (!code) {
      return '';
    }
    if (product.value.startsWith('mock') && code === 'USER_ID') {
      return $t('payment.allocReceiver.type.mockUserId');
    }
    return $t(`payment.allocReceiver.type.${code}`);
  }

  /** 接收方类型列文案 */
  function typeTextOf(row: AllocReceiverResult): string {
    return typeText(row.receiverType) || '-';
  }

  /** 接收方类型下拉 */
  const receiverTypeOptions = computed(() =>
    (config.value?.receiverTypes ?? []).map((value) => ({ label: typeText(value), value })),
  );

  /** 查询区接收方类型下拉(含已生效产品的可选值) */
  const receiverTypeQueryOptions = computed(() => receiverTypeOptions.value);

  /** 绑定状态下拉 */
  const statusOptions = computed(() =>
    STATUS_OPTIONS.map((value) => ({ label: $t(`payment.allocReceiver.status.${value}`), value })),
  );

  /** 关系类型下拉 */
  const relationTypeOptions = computed(() =>
    RELATION_TYPES.map((value) => ({ label: $t(`payment.allocReceiver.relation.${value}`), value })),
  );

  /** 当前类型是否商户编号(名称必填) */
  const isMerchantType = computed(() => formData.receiverType === 'MERCHANT_ID');

  /** 当前类型是否子商户应用 openid(sub 应用必填) */
  const isSubOpenidType = computed(() => formData.receiverType === 'PERSONAL_SUB_OPENID');

  /** 新增表单当前类型是否 openid(账号为所选应用维度) */
  const isOpenidType = computed(() => formData.receiverType === 'PERSONAL_OPENID' || isSubOpenidType.value);

  /** 重绑行接收方是否 openid 类型 */
  const bindRowIsOpenid = computed(
    () =>
      bindRow.value?.receiverType === 'PERSONAL_OPENID' || bindRow.value?.receiverType === 'PERSONAL_SUB_OPENID',
  );

  /** 重绑行是否服务商应用维度 openid(微信服务商 PERSONAL_OPENID) */
  const bindRowIsSpOpenid = computed(() => bindRow.value?.receiverType === 'PERSONAL_OPENID');

  /** 重绑行是否子商户应用维度 openid(微信服务商 PERSONAL_SUB_OPENID) */
  const bindRowIsSubOpenid = computed(() => bindRow.value?.receiverType === 'PERSONAL_SUB_OPENID');

  /** 必选类字段校验规则(下拉选择, 提示文案走词条) */
  function requiredRule(messageText: string) {
    return [{ required: true, message: messageText }];
  }

  /** 新增表单校验规则(应用字段按 appMode 显隐, 隐藏项不注册不参与校验) */
  const createRules = computed(() => {
    const mode = config.value?.appMode;
    // 商户号类型必填商户全称; 个人 openid 在分账发起时强制姓名, 仅在可发起分账的产品上提前要求,
    // 避免生成“绑定成功但无法分账”的档案(服务商产品只报备, 不强制)
    const receiverNameRules = isMerchantType.value
      ? [{ required: true, whitespace: true, message: $t('payment.allocReceiver.validate.nameMerchant') }]
      : isOpenidType.value && config.value?.allocSupported
        ? [{ required: true, whitespace: true, message: $t('payment.allocReceiver.validate.namePersonal') }]
        : [];
    return {
      receiverType: requiredRule($t('payment.allocReceiver.validate.type')),
      receiverAccount: [
        { required: true, whitespace: true, message: $t('payment.allocReceiver.validate.account') },
      ],
      receiverName: receiverNameRules,
      relationType: config.value?.hasRelation ? requiredRule($t('payment.allocReceiver.validate.relation')) : [],
      customRelation:
        formData.relationType === 'custom'
          ? [{ required: true, whitespace: true, message: $t('payment.allocReceiver.validate.customRelation') }]
          : [],
      channelAppId:
        mode === 'wechat-merchant' || mode === 'douyin'
          ? requiredRule($t('payment.allocReceiver.validate.app'))
          : [],
      spAppId:
        mode === 'wechat-isv' && config.value?.spAppRequired
          ? requiredRule($t('payment.allocReceiver.validate.spApp'))
          : [],
      // 子商户应用仅 PERSONAL_SUB_OPENID 类型必填
      subAppId:
        mode === 'wechat-isv' && isSubOpenidType.value
          ? requiredRule($t('payment.allocReceiver.validate.subApp'))
          : [],
      appRefId: mode === 'alipay' ? requiredRule($t('payment.allocReceiver.validate.app')) : [],
    };
  });

  /** 重绑表单校验规则(应用必填模式沿用新增校验) */
  const bindRules = computed(() => {
    const mode = config.value?.appMode;
    return {
      channelAppId:
        mode === 'wechat-merchant' || mode === 'douyin'
          ? requiredRule($t('payment.allocReceiver.validate.app'))
          : [],
      spAppId:
        mode === 'wechat-isv' && config.value?.spAppRequired
          ? requiredRule($t('payment.allocReceiver.validate.spApp'))
          : [],
      subAppId:
        mode === 'wechat-isv' && bindRowIsSubOpenid.value
          ? requiredRule($t('payment.allocReceiver.validate.subApp'))
          : [],
      appRefId: mode === 'alipay' ? requiredRule($t('payment.allocReceiver.validate.app')) : [],
    };
  });

  /** 新增表单当前类型是否支持扫码获取(openid/userId 类型; 商户编号/登录账号不支持; mock 无 OAuth 拟真不做扫码) */
  const canScanAccount = computed(
    () =>
      !product.value.startsWith('mock') &&
      ['PERSONAL_OPENID', 'PERSONAL_SUB_OPENID', 'USER_ID'].includes(formData.receiverType),
  );

  /** 扫码授权通道(按产品推导, 决定弹窗提示文案与账号回填来源) */
  const scanChannel = computed<'alipay' | 'douyin' | 'wechat'>(() => {
    if (product.value.startsWith('alipay')) {
      return 'alipay';
    }
    if (product.value.startsWith('douyin')) {
      return 'douyin';
    }
    return 'wechat';
  });

  /** 支付产品展示名(词条缺失时回落产品编码) */
  function productLabel(productCode?: string): string {
    if (!productCode) {
      return '-';
    }
    const i18nKey = productI18nMap[productCode];
    return i18nKey ? $t(i18nKey) : productCode;
  }

  /** 关系类型展示(自定义关系显示名称) */
  function relationText(row: AllocReceiverResult): string {
    if (!row.relationType) {
      return '-';
    }
    if (row.relationType === 'custom' && row.customRelation) {
      return row.customRelation;
    }
    return $t(`payment.allocReceiver.relation.${row.relationType}`);
  }

  /** 绑定状态展示 */
  function statusText(row: AllocReceiverResult): string {
    if (!row.status) {
      return '-';
    }
    return $t(`payment.allocReceiver.status.${row.status}`);
  }

  /** 应用标签(列表回显绑定所用应用) */
  function appLabel(row: AllocReceiverResult): string {
    if (row.channelAppId) {
      return row.channelAppId;
    }
    if (row.spAppId) {
      return row.spAppId;
    }
    if (row.directAppRefId) {
      const app = appOptions.value.find((item) => item.value === row.directAppRefId);
      return app?.label ?? row.directAppRefId;
    }
    return '-';
  }

  /** 表格空态文案(未选通道商户时提示先选择, 端点按通道商户分派) */
  const emptyText = computed(() => {
    if (!appliedChannelMchNo.value) {
      return $t('payment.allocReceiver.empty.selectChannelMch');
    }
    if (!config.value) {
      return $t('payment.allocReceiver.empty.unsupportedProduct');
    }
    return $t('payment.allocReceiver.empty.none');
  });

  /** 本地筛选(关键字/接收方类型/绑定状态; page 端点不支持关键字) */
  const filteredRecords = computed(() => {
    const keyword = appliedKeyword.value.trim().toLowerCase();
    return records.value.filter((row) => {
      if (appliedReceiverType.value && row.receiverType !== appliedReceiverType.value) {
        return false;
      }
      if (appliedStatus.value && row.status !== appliedStatus.value) {
        return false;
      }
      if (!keyword) {
        return true;
      }
      return [row.receiverAccount, row.receiverName, row.alias].some((value) =>
        (value ?? '').toLowerCase().includes(keyword),
      );
    });
  });

  /** 本地分页切片 */
  const tableData = computed(() => {
    const start = (pageConfig.value.currentPage - 1) * pageConfig.value.pageSize;
    return filteredRecords.value.slice(start, start + pageConfig.value.pageSize);
  });

  // 过滤结果变化: 同步总数, 当前页越界时回退到最后一页
  watch(
    filteredRecords,
    (list) => {
      pageConfig.value.total = list.length;
      const maxPage = Math.max(1, Math.ceil(list.length / pageConfig.value.pageSize));
      if (pageConfig.value.currentPage > maxPage) {
        pageConfig.value.currentPage = maxPage;
      }
    },
    { immediate: true },
  );

  /**
   * 加载通道商户候选(只含已接入接收方的产品, 适配器已过滤)
   *
   * 运营端按商户筛选收窄; 商户端登录态已限定商户, 不传商户号;
   * 通道子页按固定产品再收窄候选(适配器只保证产品在端支持范围内, 具体通道由本页决定)。
   */
  function loadChannelMchOptions() {
    const mchNo = props.showMerchant
      ? lockedMchNo.value || (queryForm.value.mchNo ? String(queryForm.value.mchNo) : undefined)
      : undefined;
    channelMchLoading.value = true;
    return props.adapter
      .loadChannelMchOptions(mchNo)
      .then((list) => {
        channelMchOptions.value = (list || []).filter((option) => matchFixedProduct(option));
        // 手动选中的通道商户不在新候选内时清空(上下文锁定的值保留, 只影响回显)
        const current = queryForm.value.channelMchNo ? String(queryForm.value.channelMchNo) : '';
        if (
          current &&
          !lockedChannelMchNo.value &&
          !channelMchOptions.value.some((item) => item.channelMchNo === current)
        ) {
          queryForm.value.channelMchNo = undefined;
        }
      })
      .catch(() => {
        channelMchOptions.value = [];
      })
      .finally(() => {
        channelMchLoading.value = false;
      });
  }

  /**
   * 按通道商户全量拉取接收方记录(分页端点循环拉取到末页)
   *
   * 关键字/类型/状态筛选由前端本地完成(page 端点无 keyword 参数), 因此这里取全量后本地分页。
   */
  function fetchAllRecords(productCode: string, channelMchNo: string): Promise<AllocReceiverResult[]> {
    const all: AllocReceiverResult[] = [];
    const mchNo = props.showMerchant ? effectiveMchNo.value || undefined : undefined;
    const step = (current: number): Promise<AllocReceiverResult[]> =>
      props.adapter.page(productCode, { channelMchNo, current, mchNo, size: FETCH_PAGE_SIZE }).then((res) => {
        const list = res.records ?? [];
        all.push(...list);
        const total = Number(res.total) || 0;
        if (list.length < FETCH_PAGE_SIZE || all.length >= total || current >= MAX_FETCH_PAGES) {
          return all;
        }
        return step(current + 1);
      });
    return step(1);
  }

  /**
   * 查询接收方列表
   *
   * 通道商户未选或无产品配置时不发请求(端点按通道商户的产品分派);
   * loadSeq 作废在途请求, 快速切换通道商户时避免旧响应覆盖新列表。
   */
  function loadRecords() {
    const seq = ++loadSeq;
    if (!product.value || !appliedChannelMchNo.value) {
      records.value = [];
      loading.value = false;
      return;
    }
    loading.value = true;
    fetchAllRecords(product.value, appliedChannelMchNo.value)
      .then((list) => {
        if (seq === loadSeq) {
          records.value = list;
        }
      })
      .catch(() => {
        if (seq === loadSeq) {
          records.value = [];
        }
      })
      .finally(() => {
        if (seq === loadSeq) {
          loading.value = false;
        }
      });
  }

  /**
   * 查询按钮: 生效筛选条件并重查
   */
  function handleQuery() {
    appliedKeyword.value = queryForm.value.keyword ? String(queryForm.value.keyword) : '';
    appliedReceiverType.value = queryForm.value.receiverType ? String(queryForm.value.receiverType) : '';
    appliedStatus.value = queryForm.value.status ? String(queryForm.value.status) : '';
    pageConfig.value.currentPage = 1;
    loadRecords();
  }

  /**
   * 重置: 锁定态只清可选字段(不退出作用域)
   */
  function resetQuery() {
    scope.resetQuery();
    appliedKeyword.value = '';
    appliedReceiverType.value = '';
    appliedStatus.value = '';
    pageConfig.value.currentPage = 1;
    loadChannelMchOptions();
    // 通道商户被重置清空时 watch 已清列表; 仍选有通道商户时重查一次
    const next = queryForm.value.channelMchNo ? String(queryForm.value.channelMchNo) : '';
    if (next === appliedChannelMchNo.value) {
      loadRecords();
    }
  }

  function handlePageChange({ currentPage, pageSize }: { currentPage: number; pageSize: number }) {
    pageConfig.value.currentPage = currentPage;
    pageConfig.value.pageSize = pageSize;
  }

  // 通道商户变化: 同步生效值并重查(产品随之切换, 列表/新增表单按新产品的端点与差异重建)
  watch(
    () => queryForm.value.channelMchNo,
    (value) => {
      const next = value ? String(value) : '';
      if (next === appliedChannelMchNo.value) {
        return;
      }
      appliedChannelMchNo.value = next;
      pageConfig.value.currentPage = 1;
      // 接收方类型随产品变化(可选值集合不同), 切换通道商户时清空类型筛选, 避免残留无效条件
      appliedReceiverType.value = '';
      queryForm.value.receiverType = undefined;
      // 运营端: 通道商户归属商户随选择带出, 供创建/扫码参数使用(上下文锁定的商户优先)
      if (props.showMerchant && next && !lockedMchNo.value) {
        const option = channelMchOptions.value.find((item) => item.channelMchNo === next);
        if (option?.mchNo && queryForm.value.mchNo !== option.mchNo) {
          queryForm.value.mchNo = option.mchNo;
        }
      }
      loadRecords();
    },
  );

  // 商户筛选变化: 通道商户候选收窄(锁定商户在 setup 已写入, 首轮由 onMounted 统一加载)
  watch(
    () => queryForm.value.mchNo,
    () => {
      loadChannelMchOptions();
    },
  );

  /**
   * 加载应用下拉(按产品模式)
   */
  function loadAppOptions() {
    const currentConfig = config.value;
    if (!currentConfig || currentConfig.appMode === 'none') {
      appOptions.value = [];
      spAppOptions.value = [];
      subAppOptions.value = [];
      return;
    }
    appLoading.value = true;
    props.adapter
      .loadAppOptions({
        appMode: currentConfig.appMode,
        channelMchNo: appliedChannelMchNo.value,
        mchNo: effectiveMchNo.value || undefined,
        product: product.value,
      })
      .then((result) => {
        appOptions.value = result.appOptions ?? [];
        spAppOptions.value = result.spAppOptions ?? [];
        subAppOptions.value = result.subAppOptions ?? [];
      })
      .catch(() => {
        appOptions.value = [];
        spAppOptions.value = [];
        subAppOptions.value = [];
      })
      .finally(() => {
        appLoading.value = false;
      });
  }

  /**
   * 打开新增弹窗(通道商户为页面当前生效的通道商户, 仅展示不可改)
   */
  function openCreate() {
    // 固定产品子页在未选通道商户时也能解析出产品, 因此通道商户需单独判空(端点按通道商户分派)
    if (!config.value || !appliedChannelMchNo.value) {
      message.warning($t('payment.allocReceiver.message.selectChannelMchFirst'));
      return;
    }
    Object.assign(formData, {
      receiverType: '',
      receiverAccount: '',
      receiverName: '',
      alias: '',
      relationType: '',
      customRelation: '',
      channelAppId: '',
      spAppId: '',
      subAppId: '',
      appRefId: '',
    });
    loadAppOptions();
    formVisible.value = true;
  }

  /**
   * 提交新增(一步绑定, 失败记录保留由列表状态展示)
   */
  async function submitCreate() {
    // 前端校验(敏感字段不由后端必填约束), 走 form rules
    try {
      await formRef.value?.validate();
    } catch {
      // 校验失败: 表单已标红定位到字段, 中止提交
      return;
    }
    const currentConfig = config.value;
    if (!currentConfig) {
      return;
    }
    if (props.showMerchant && !effectiveMchNo.value) {
      message.warning($t('payment.allocReceiver.message.mchUnresolved'));
      return;
    }
    const mode = currentConfig.appMode;
    const param: AllocReceiverCreateParam = {
      alias: formData.alias?.trim() || undefined,
      channelMchNo: appliedChannelMchNo.value,
      customRelation: formData.customRelation || undefined,
      mchNo: effectiveMchNo.value || undefined,
      receiverAccount: formData.receiverAccount.trim(),
      receiverName: formData.receiverName?.trim() || undefined,
      receiverType: formData.receiverType,
      relationType: currentConfig.hasRelation ? formData.relationType : undefined,
    };
    // 应用字段按模式收集
    switch (mode) {
      case 'alipay': {
        param.appRefId = formData.appRefId;

        break;
      }
      case 'douyin':
      case 'wechat-merchant': {
        param.channelAppId = formData.channelAppId;

        break;
      }
      case 'wechat-isv': {
        param.spAppId = formData.spAppId;
        // 子商户应用仅 PERSONAL_SUB_OPENID 有意义, 其余类型隐藏不提交(防切换类型残留)
        param.subAppId = isSubOpenidType.value ? formData.subAppId : undefined;

        break;
      }
      // No default
    }
    formSaving.value = true;
    try {
      await props.adapter.create(product.value, param);
      formVisible.value = false;
      message.success($t('payment.allocReceiver.message.createSuccess'));
      loadRecords();
    } finally {
      formSaving.value = false;
    }
  }

  /**
   * 打开查看详情弹窗
   */
  function openView(row: AllocReceiverResult) {
    viewRow.value = row;
    // 支付宝直连的应用引用需下拉数据解析显示名称
    if (config.value?.appMode === 'alipay') {
      loadAppOptions();
    }
    viewVisible.value = true;
  }

  /**
   * 打开别名弹窗(回填现有别名)
   */
  function openAliasModal(row: AllocReceiverResult) {
    aliasRow.value = row;
    aliasValue.value = row.alias ?? '';
    aliasVisible.value = true;
  }

  /**
   * 保存别名(空串提交即清空)
   */
  async function submitAlias() {
    const row = aliasRow.value;
    if (!row?.id) {
      return;
    }
    aliasSaving.value = true;
    try {
      await props.adapter.updateAlias(product.value, row.id, aliasValue.value.trim());
      aliasVisible.value = false;
      message.success($t('payment.allocReceiver.message.aliasSaveSuccess'));
      loadRecords();
    } finally {
      aliasSaving.value = false;
    }
  }

  /**
   * 打开重绑弹窗(预填落库应用, 选错应用可在此更换)
   */
  function openBindModal(row: AllocReceiverResult) {
    bindRow.value = row;
    Object.assign(bindForm, {
      channelAppId: row.channelAppId ?? '',
      spAppId: row.spAppId ?? '',
      subAppId: row.subAppId ?? '',
      appRefId: row.directAppRefId ?? '',
    });
    loadAppOptions();
    bindVisible.value = true;
  }

  /**
   * 提交重新绑定(应用字段按模式收集, 留空沿用后端落库值)
   */
  async function submitBind() {
    const row = bindRow.value;
    if (!row?.id) {
      return;
    }
    // 应用必填模式沿用新增校验(已预填落库值, 一般非空), 走 form rules
    try {
      await bindFormRef.value?.validate();
    } catch {
      // 校验失败: 表单已标红定位到字段, 中止提交
      return;
    }
    const mode = config.value?.appMode;
    actionLoading.value = true;
    try {
      const data: AllocReceiverBindParam = {};
      switch (mode) {
        case 'alipay': {
          data.appRefId = bindForm.appRefId;

          break;
        }
        case 'douyin':
        case 'wechat-merchant': {
          data.channelAppId = bindForm.channelAppId;

          break;
        }
        case 'wechat-isv': {
          data.spAppId = bindForm.spAppId;
          // 子商户应用仅 PERSONAL_SUB_OPENID 有意义, 其余类型隐藏不提交(留空沿用落库值)
          data.subAppId = bindRowIsSubOpenid.value ? bindForm.subAppId || undefined : undefined;

          break;
        }
        // No default
      }
      await props.adapter.bind(product.value, row.id, data);
      message.success($t('payment.allocReceiver.message.bindSuccess'));
      bindVisible.value = false;
      loadRecords();
    } finally {
      actionLoading.value = false;
    }
  }

  /**
   * 解绑(通道侧解绑接收方, 影响后续分账, 二次确认)
   */
  function handleUnbind(row: AllocReceiverResult) {
    confirm({
      title: $t('payment.allocReceiver.confirm.unbindTitle'),
      content: $t('payment.allocReceiver.confirm.unbindContent', {
        account: row.receiverName || row.receiverAccount,
      }),
      // 解绑影响通道侧分账资金流向, 确认框确定按钮用危险红色
      okButtonProps: { danger: true },
      okText: $t('payment.allocReceiver.action.unbind'),
      onOk() {
        actionLoading.value = true;
        return props.adapter
          .unbind(product.value, row.id!)
          .then(() => {
            message.success($t('payment.allocReceiver.message.unbindSuccess'));
            loadRecords();
          })
          .finally(() => {
            actionLoading.value = false;
          });
      },
    });
  }

  /**
   * 删除(危险操作, 仅绑定失败/已解绑状态; 删除仅清本地档案)
   */
  function handleDelete(row: AllocReceiverResult) {
    confirm({
      title: $t('payment.allocReceiver.confirm.deleteTitle'),
      content: $t('payment.allocReceiver.confirm.deleteContent', {
        account: row.receiverName || row.receiverAccount,
      }),
      okButtonProps: { danger: true },
      okText: $t('payment.allocReceiver.action.delete'),
      onOk() {
        return props.adapter.remove(product.value, row.id!).then(() => {
          message.success($t('payment.allocReceiver.message.deleteSuccess'));
          loadRecords();
        });
      },
    });
  }

  /**
   * 执行行操作(下拉菜单与单项直出共用同一分发入口)
   */
  function handleActionClick(row: AllocReceiverResult, key: string) {
    if (key === 'alias') {
      openAliasModal(row);
    }
    if (key === 'delete') {
      handleDelete(row);
    }
  }

  /** 行更多菜单(改别名对所有状态可用; 删除仅非绑定状态, 危险操作置底红色) */
  function getActionMenu(row: AllocReceiverResult): MenuProps {
    const items: MenuProps['items'] = [{ key: 'alias', label: $t('payment.allocReceiver.action.alias') }];
    if (row.status !== 'bound') {
      items.push({ type: 'divider' }, { key: 'delete', label: $t('payment.allocReceiver.action.delete'), danger: true });
    }
    return {
      items,
      onClick: ({ key }: { key: string }) => handleActionClick(row, key),
    };
  }

  /** 菜单叶子项(排除分隔线与空项, 用于单项直出) */
  type MenuLeaf = Exclude<NonNullable<MenuProps['items']>[number], null | { type: 'divider' }>;

  /**
   * 单项操作直出: 菜单只剩一项时不套下拉, 直接渲染按钮(危险项保留 danger)
   */
  function getSingleAction(row: AllocReceiverResult): MenuLeaf | null {
    const items = getActionMenu(row).items ?? [];
    const actions = items.filter((item): item is MenuLeaf => !!item && item.type !== 'divider');
    return actions.length === 1 ? (actions[0] ?? null) : null;
  }

  /**
   * 执行单项操作(与下拉菜单共用同一分发入口)
   */
  function runSingleAction(row: AllocReceiverResult) {
    const action = getSingleAction(row);
    if (!action?.key) {
      return;
    }
    handleActionClick(row, String(action.key));
  }

  /**
   * 轮询扫码授权结果, 成功回填接收方账号(微信/抖音回填 openId, 支付宝回填 userId)
   */
  const { pause: pauseScanPolling, resume: resumeScanPolling } = useIntervalFn(
    async () => {
      const queryCode = scanAuthUrl.value.queryCode;
      if (!queryCode) {
        pauseScanPolling();
        return;
      }
      try {
        const data = await props.adapter.scanQueryResult(queryCode);
        if (data?.status === AuthStatus.SUCCESS) {
          const account = scanChannel.value === 'alipay' ? data.userId : data.openId;
          if (account) {
            formData.receiverAccount = account;
            message.success($t('payment.allocReceiver.message.scanSuccess'));
          }
          pauseScanPolling();
          scanVisible.value = false;
        } else if (data?.status === AuthStatus.NOT_EXIST) {
          pauseScanPolling();
          message.error($t('payment.allocReceiver.message.scanFailed'));
        }
      } catch {
        pauseScanPolling();
      }
    },
    3000,
    { immediate: false },
  );

  /**
   * 打开扫码获取账号弹窗: 先校验应用必选并生成授权链接, 成功后再开弹窗轮询(失败不闪弹窗)
   */
  async function handleScanAccount() {
    // 微信/抖音 openid 与所选应用维度绑定, 须先选定对应应用(支付宝 userId 全局无应用维度)
    const mode = config.value?.appMode;
    const appFields: string[] = [];
    if (mode === 'wechat-merchant' || mode === 'douyin') {
      appFields.push('channelAppId');
    }
    if (mode === 'wechat-isv') {
      if (formData.receiverType === 'PERSONAL_OPENID') {
        appFields.push('spAppId');
      }
      if (isSubOpenidType.value) {
        appFields.push('subAppId');
      }
    }
    if (appFields.length > 0) {
      try {
        // 仅校验应用字段, 未选时表单标红定位到字段
        await formRef.value?.validate(appFields);
      } catch {
        return;
      }
    }
    pauseScanPolling();
    scanAuthUrl.value = {};
    scanGenerating.value = true;
    try {
      const param: AllocReceiverScanAuthParam = {
        channelMchNo: appliedChannelMchNo.value,
        mchNo: effectiveMchNo.value || undefined,
        product: product.value,
        receiverType: formData.receiverType,
      };
      // 应用字段按模式收集(与新增提交一致, 防切换类型残留)
      switch (mode) {
        case 'douyin':
        case 'wechat-merchant': {
          param.channelAppId = formData.channelAppId;

          break;
        }
        case 'wechat-isv': {
          param.spAppId = formData.spAppId;
          param.subAppId = isSubOpenidType.value ? formData.subAppId : undefined;

          break;
        }
        // No default
      }
      const result = await props.adapter.scanGenerateUrl(param);
      scanAuthUrl.value = result ?? {};
      // 生成成功才开弹窗, 失败时弹窗不出现(错误提示由全局拦截器展示, 避免闪屏)
      if (scanAuthUrl.value.queryCode) {
        scanVisible.value = true;
        resumeScanPolling();
      }
    } catch {
      // 失败无需处理, 弹窗未打开, 错误提示由全局拦截器展示
    } finally {
      scanGenerating.value = false;
    }
  }

  /**
   * 关闭扫码弹窗: 停止轮询并清空状态
   */
  function closeScanModal() {
    pauseScanPolling();
    scanVisible.value = false;
    scanAuthUrl.value = {};
  }

  onBeforeUnmount(() => {
    pauseScanPolling();
  });

  onMounted(() => {
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    // 固定通道商户子页先把锁定值写入查询条件(与 URL 带入同一处理路径)
    if (props.fixedChannelMchNo) {
      queryForm.value.channelMchNo = props.fixedChannelMchNo;
    }
    appliedChannelMchNo.value = queryForm.value.channelMchNo
      ? String(queryForm.value.channelMchNo)
      : '';
    loadChannelMchOptions().then(() => {
      loadRecords();
    });
  });
</script>

<template>
  <div class="list-page-compact">
    <!-- 公共页: 上下文提示条保持原有形态 -->
    <div v-if="active && !channelScoped" class="mb-4">
      <ContextScopeAlert
        :action-text="$t('payment.allocReceiver.contextScope.showAll')"
        @show-all="scope.exitScope()"
      >
        {{ scopeAlertText }}
      </ContextScopeAlert>
    </div>

    <!-- 公共页查询卡(子页只有类型/状态/关键字, 并入表格卡顶部, 不再单独占一张空卡) -->
    <a-card v-if="!channelScoped">
      <a-form layout="inline" class="!mb-0">
        <a-form-item v-if="showMerchant && !hideMerchantFilter" :label="$t('payment.allocReceiver.query.merchant')">
          <MerchantSelect
            v-model="queryForm.mchNo"
            :disabled="!!lockedMchNo"
            :loader="merchantLoader"
            :placeholder="$t('payment.allocReceiver.query.selectPlaceholder')"
            style="width: 220px"
          />
        </a-form-item>
        <a-form-item v-if="!hideChannelMchFilter" :label="$t('payment.allocReceiver.query.channelMch')">
          <ChannelMerchantSelect
            v-model:value="queryForm.channelMchNo"
            :disabled="!!lockedChannelMchNo || channelMchLoading"
            :options="channelMchOptions"
            :placeholder="$t('payment.allocReceiver.query.channelMchPlaceholder')"
            style="width: 280px"
          />
        </a-form-item>
        <a-form-item :label="$t('payment.allocReceiver.query.receiverType')">
          <a-select
            v-model:value="queryForm.receiverType"
            allow-clear
            :disabled="!config"
            :options="receiverTypeQueryOptions"
            :placeholder="$t('payment.allocReceiver.query.typePlaceholder')"
            style="width: 180px"
          />
        </a-form-item>
        <a-form-item :label="$t('payment.allocReceiver.query.status')">
          <a-select
            v-model:value="queryForm.status"
            allow-clear
            :options="statusOptions"
            :placeholder="$t('payment.allocReceiver.query.statusPlaceholder')"
            style="width: 160px"
          />
        </a-form-item>
        <a-form-item :label="$t('payment.allocReceiver.query.keyword')">
          <a-input
            v-model:value="queryForm.keyword"
            allow-clear
            :placeholder="$t('payment.allocReceiver.query.keywordPlaceholder')"
            style="width: 220px"
            @press-enter="handleQuery"
          />
        </a-form-item>
        <a-form-item>
          <a-space>
            <a-button type="primary" @click="handleQuery">
              {{ $t('payment.allocReceiver.action.query') }}
            </a-button>
            <a-button @click="resetQuery">{{ $t('payment.allocReceiver.action.reset') }}</a-button>
          </a-space>
        </a-form-item>
      </a-form>
    </a-card>

    <div :class="channelScoped ? '' : 'mt-4'">
      <a-card>
        <!-- 工作台子页页头: 与内容同卡(对齐通道路由等子页), 通道商户名按统一形态灰色括号展示 -->
        <template v-if="channelScoped" #title>
          <PageTitleBar back :title="channelPageTitle" :name="channelMchName" @back="handleBack" />
        </template>
        <!-- 子页查询行: 上下文已锁定, 只剩类型/状态/关键字 -->
        <a-form v-if="channelScoped" layout="inline" class="!mb-3">
          <a-form-item :label="$t('payment.allocReceiver.query.receiverType')">
            <a-select
              v-model:value="queryForm.receiverType"
              allow-clear
              :disabled="!config"
              :options="receiverTypeQueryOptions"
              :placeholder="$t('payment.allocReceiver.query.typePlaceholder')"
              style="width: 180px"
            />
          </a-form-item>
          <a-form-item :label="$t('payment.allocReceiver.query.status')">
            <a-select
              v-model:value="queryForm.status"
              allow-clear
              :options="statusOptions"
              :placeholder="$t('payment.allocReceiver.query.statusPlaceholder')"
              style="width: 160px"
            />
          </a-form-item>
          <a-form-item :label="$t('payment.allocReceiver.query.keyword')">
            <a-input
              v-model:value="queryForm.keyword"
              allow-clear
              :placeholder="$t('payment.allocReceiver.query.keywordPlaceholder')"
              style="width: 220px"
              @press-enter="handleQuery"
            />
          </a-form-item>
          <a-form-item>
            <a-space>
              <a-button type="primary" @click="handleQuery">
                {{ $t('payment.allocReceiver.action.query') }}
              </a-button>
              <a-button @click="resetQuery">{{ $t('payment.allocReceiver.action.reset') }}</a-button>
            </a-space>
          </a-form-item>
        </a-form>
        <vxe-toolbar ref="xToolbar" custom refresh :refresh-options="{ queryMethod: loadRecords }">
          <template #buttons>
            <a-button v-if="!readonly" type="primary" :disabled="!config" @click="openCreate">
              {{ $t('payment.allocReceiver.action.create') }}
            </a-button>
          </template>
        </vxe-toolbar>
        <vxe-table
          ref="xTable"
          :data="tableData"
          :empty-text="emptyText"
          :loading="loading"
          :row-config="{ keyField: 'id' }"
        >
          <vxe-column type="seq" :title="$t('payment.allocReceiver.column.seq')" width="60" align="center" />
          <vxe-column field="receiverType" :title="$t('payment.allocReceiver.column.receiverType')" :min-width="150">
            <template #default="{ row }">{{ typeTextOf(row) }}</template>
          </vxe-column>
          <!-- 账号较长被截断, 悬浮显示完整内容 -->
          <vxe-column field="receiverAccount" :title="$t('payment.allocReceiver.column.receiverAccount')" :min-width="190">
            <template #default="{ row }">
              <a-tooltip :title="row.receiverAccount">
                <span class="block truncate">{{ row.receiverAccount || '-' }}</span>
              </a-tooltip>
            </template>
          </vxe-column>
          <vxe-column field="receiverName" :title="$t('payment.allocReceiver.column.receiverName')" :min-width="140" show-overflow>
            <template #default="{ row }">{{ row.receiverName || '-' }}</template>
          </vxe-column>
          <vxe-column field="alias" :title="$t('payment.allocReceiver.column.alias')" :min-width="130" show-overflow>
            <template #default="{ row }">{{ row.alias || '-' }}</template>
          </vxe-column>
          <!-- 分账关系类型(微信/抖音; 无关系语义的产品展示占位, 列固定避免切通道商户时 vxe 动态列错位) -->
          <vxe-column field="relationType" :title="$t('payment.allocReceiver.column.relation')" :min-width="120">
            <template #default="{ row }">{{ config?.hasRelation ? relationText(row) : '-' }}</template>
          </vxe-column>
          <!-- 绑定应用(无应用维度的产品展示占位) -->
          <vxe-column field="app" :title="$t('payment.allocReceiver.column.app')" :min-width="160">
            <template #default="{ row }">
              <a-tooltip :title="appLabel(row)">
                <span class="block truncate text-xs">{{ appLabel(row) }}</span>
              </a-tooltip>
            </template>
          </vxe-column>
          <!-- 所属商户在子页里由上下文固定, 不再占列; 公共页照常展示 -->
          <vxe-column v-if="showMerchant && !channelScoped" field="mchNo" :title="$t('payment.allocReceiver.column.mchNo')" :min-width="150" show-overflow>
            <template #default="{ row }">{{ row.mchNo || '-' }}</template>
          </vxe-column>
          <vxe-column
            v-if="!lockedChannelMchNo"
            field="channelMchNo"
            :title="$t('payment.allocReceiver.column.channelMchNo')"
            :min-width="200"
            show-overflow
          >
            <template #default="{ row }">{{ row.channelMchNo || '-' }}</template>
          </vxe-column>
          <vxe-column field="status" :title="$t('payment.allocReceiver.column.status')" :min-width="110" align="center">
            <template #default="{ row }">
              <a-tooltip :title="row.errorMsg">
                <a-tag :color="STATUS_COLOR[row.status ?? ''] ?? 'default'">
                  {{ statusText(row) }}
                </a-tag>
              </a-tooltip>
            </template>
          </vxe-column>
          <vxe-column
            field="bindTime"
            :title="$t('payment.allocReceiver.column.bindTime')"
            :min-width="170"
            formatter="formatDateTime"
          />
          <vxe-column
            field="unbindTime"
            :title="$t('payment.allocReceiver.column.unbindTime')"
            :min-width="170"
            formatter="formatDateTime"
          />
          <vxe-column
            fixed="right"
            :width="actionColumnWidth"
            :show-overflow="false"
            :title="$t('payment.allocReceiver.column.action')"
          >
            <template #default="{ row }">
              <a-space :size="2">
                <template #separator>
                  <a-divider type="vertical" />
                </template>
                <!-- 查看详情(完整账号/应用/失败原因) -->
                <a-button type="link" size="small" @click="openView(row)">
                  {{ $t('payment.allocReceiver.action.view') }}
                </a-button>
                <!-- 已绑定: 解绑(危险操作, 二次确认) -->
                <a-button
                  v-if="!readonly && row.status === 'bound'"
                  type="link"
                  size="small"
                  danger
                  :loading="actionLoading"
                  @click="handleUnbind(row)"
                >
                  {{ $t('payment.allocReceiver.action.unbind') }}
                </a-button>
                <!-- 绑定失败/已解绑: 重新绑定(可换应用) -->
                <a-button
                  v-if="!readonly && row.status !== 'bound'"
                  type="link"
                  size="small"
                  @click="openBindModal(row)"
                >
                  {{ $t('payment.allocReceiver.action.rebind') }}
                </a-button>
                <!-- 单项直出, 不套下拉 -->
                <a-button
                  v-if="!readonly && getSingleAction(row)"
                  type="link"
                  size="small"
                  :danger="!!getSingleAction(row)?.danger"
                  :disabled="!!getSingleAction(row)?.disabled"
                  @click="runSingleAction(row)"
                >
                  {{ getSingleAction(row)?.label }}
                </a-button>
                <!-- 更多: 改别名(全状态可用) + 删除(仅非绑定状态, 危险操作置底) -->
                <a-dropdown
                  v-else-if="!readonly && getActionMenu(row).items?.length"
                  :menu="getActionMenu(row)"
                >
                  <a-button type="link" size="small">
                    {{ $t('payment.allocReceiver.action.more') }}
                    <IconifyIcon icon="ant-design:down-outlined" class="inline" />
                  </a-button>
                </a-dropdown>
              </a-space>
            </template>
          </vxe-column>
        </vxe-table>
        <vxe-pager
          size="medium"
          :loading="loading"
          :current-page="pageConfig.currentPage"
          :page-size="pageConfig.pageSize"
          :total="pageConfig.total"
          @page-change="handlePageChange"
        />
      </a-card>
    </div>

    <!-- 新增弹窗(通道商户为页面当前生效的通道商户, 端点按其产品分派) -->
    <a-modal
      v-model:open="formVisible"
      :title="$t('payment.allocReceiver.modal.createTitle')"
      :confirm-loading="formSaving"
      :width="560"
      @ok="submitCreate"
    >
      <a-form ref="formRef" class="mt-2" layout="vertical" :model="formData" :rules="createRules">
        <a-form-item :label="$t('payment.allocReceiver.form.channelMch')">
          <a-input :value="`${productLabel(product)}｜${appliedChannelMchNo}`" disabled />
        </a-form-item>
        <a-form-item :label="$t('payment.allocReceiver.form.receiverType')" name="receiverType">
          <a-select
            v-model:value="formData.receiverType"
            :options="receiverTypeOptions"
            :placeholder="$t('payment.allocReceiver.form.selectPlaceholder')"
          />
        </a-form-item>
        <a-form-item :label="$t('payment.allocReceiver.form.receiverAccount')" name="receiverAccount">
          <a-input
            v-model:value="formData.receiverAccount"
            :placeholder="$t('payment.allocReceiver.form.accountPlaceholder')"
          >
            <!-- 扫码获取账号(openid/userId 类型可用) -->
            <template v-if="canScanAccount" #suffix>
              <a-button size="small" type="link" :loading="scanGenerating" @click="handleScanAccount">
                <template #icon>
                  <IconifyIcon icon="ant-design:scan-outlined" class="inline" />
                </template>
                {{ $t('payment.allocReceiver.form.scan') }}
              </a-button>
            </template>
          </a-input>
        </a-form-item>
        <a-form-item
          :extra="
            isMerchantType
              ? $t('payment.allocReceiver.form.nameMerchantTip')
              : isOpenidType && config?.allocSupported
                ? $t('payment.allocReceiver.validate.namePersonal')
                : undefined
          "
          :label="$t('payment.allocReceiver.form.receiverName')"
          name="receiverName"
        >
          <a-input
            v-model:value="formData.receiverName"
            :placeholder="$t('payment.allocReceiver.form.namePlaceholder')"
          />
        </a-form-item>
        <!-- 别名(本地备注, 不上送通道, 选填; 后续可随时修改) -->
        <a-form-item
          :extra="$t('payment.allocReceiver.form.aliasTip')"
          :label="$t('payment.allocReceiver.form.alias')"
          name="alias"
        >
          <a-input
            v-model:value="formData.alias"
            allow-clear
            :maxlength="50"
            :placeholder="$t('payment.allocReceiver.form.aliasPlaceholder')"
          />
        </a-form-item>
        <!-- 分账关系类型(微信/抖音) -->
        <template v-if="config?.hasRelation">
          <a-form-item :label="$t('payment.allocReceiver.form.relation')" name="relationType">
            <a-select
              v-model:value="formData.relationType"
              :options="relationTypeOptions"
              :placeholder="$t('payment.allocReceiver.form.selectPlaceholder')"
            />
          </a-form-item>
          <a-form-item
            v-if="formData.relationType === 'custom'"
            :label="$t('payment.allocReceiver.form.customRelation')"
            name="customRelation"
          >
            <a-input
              v-model:value="formData.customRelation"
              :placeholder="$t('payment.allocReceiver.form.customRelationPlaceholder')"
            />
          </a-form-item>
        </template>
        <!-- 绑定应用(微信直连) -->
        <a-form-item
          v-if="config?.appMode === 'wechat-merchant'"
          :extra="isOpenidType ? $t('payment.allocReceiver.form.openidTip') : undefined"
          :label="$t('payment.allocReceiver.form.app')"
          name="channelAppId"
        >
          <a-select
            v-model:value="formData.channelAppId"
            :loading="appLoading"
            :options="appOptions"
            option-filter-prop="label"
            :placeholder="$t('payment.allocReceiver.form.appPlaceholder')"
            show-search
          />
        </a-form-item>
        <!-- 绑定应用(微信服务商: sp 为调用凭据(商户端由后端解析) + sub 仅子商户 openid 类型) -->
        <template v-if="config?.appMode === 'wechat-isv'">
          <a-form-item
            v-if="config.spAppRequired || spAppOptions.length > 0"
            :extra="formData.receiverType === 'PERSONAL_OPENID' ? $t('payment.allocReceiver.form.openidTip') : undefined"
            :label="$t('payment.allocReceiver.form.spApp')"
            name="spAppId"
          >
            <a-select
              v-model:value="formData.spAppId"
              :loading="appLoading"
              :options="spAppOptions"
              option-filter-prop="label"
              :placeholder="$t('payment.allocReceiver.form.appPlaceholder')"
              show-search
            />
          </a-form-item>
          <!-- 子商户应用仅 PERSONAL_SUB_OPENID 时有意义, 其余类型隐藏 -->
          <a-form-item
            v-if="isSubOpenidType"
            :extra="$t('payment.allocReceiver.form.openidTip')"
            :label="$t('payment.allocReceiver.form.subApp')"
            name="subAppId"
          >
            <a-select
              v-model:value="formData.subAppId"
              :loading="appLoading"
              :options="subAppOptions"
              allow-clear
              option-filter-prop="label"
              :placeholder="$t('payment.allocReceiver.form.selectPlaceholder')"
              show-search
            />
          </a-form-item>
        </template>
        <!-- 绑定应用(支付宝直连) -->
        <a-form-item
          v-if="config?.appMode === 'alipay'"
          :label="$t('payment.allocReceiver.form.app')"
          name="appRefId"
        >
          <a-select
            v-model:value="formData.appRefId"
            :loading="appLoading"
            :options="appOptions"
            option-filter-prop="label"
            :placeholder="$t('payment.allocReceiver.form.appPlaceholder')"
            show-search
          />
        </a-form-item>
        <!-- 绑定应用(抖音) -->
        <a-form-item
          v-if="config?.appMode === 'douyin'"
          :extra="isOpenidType ? $t('payment.allocReceiver.form.openidTip') : undefined"
          :label="$t('payment.allocReceiver.form.app')"
          name="channelAppId"
        >
          <a-select
            v-model:value="formData.channelAppId"
            :loading="appLoading"
            :options="appOptions"
            option-filter-prop="label"
            :placeholder="$t('payment.allocReceiver.form.appPlaceholder')"
            show-search
          />
        </a-form-item>
      </a-form>
    </a-modal>

    <!-- 重新绑定弹窗(可更换绑定所用应用) -->
    <a-modal
      v-model:open="bindVisible"
      :confirm-loading="actionLoading"
      :title="$t('payment.allocReceiver.modal.bindTitle')"
      :width="520"
      @ok="submitBind"
    >
      <div class="mb-2 text-xs leading-5 text-muted-foreground">
        {{ $t('payment.allocReceiver.modal.bindTip') }}
      </div>
      <a-form ref="bindFormRef" layout="vertical" :model="bindForm" :rules="bindRules">
        <!-- 绑定应用(微信直连) -->
        <a-form-item
          v-if="config?.appMode === 'wechat-merchant'"
          :extra="bindRowIsOpenid ? $t('payment.allocReceiver.form.openidTip') : undefined"
          :label="$t('payment.allocReceiver.form.app')"
          name="channelAppId"
        >
          <a-select
            v-model:value="bindForm.channelAppId"
            :loading="appLoading"
            :options="appOptions"
            option-filter-prop="label"
            :placeholder="$t('payment.allocReceiver.form.appPlaceholder')"
            show-search
          />
        </a-form-item>
        <!-- 绑定应用(微信服务商: sp 为调用凭据(商户端由后端解析) + sub 仅子商户 openid 类型) -->
        <template v-if="config?.appMode === 'wechat-isv'">
          <a-form-item
            v-if="config.spAppRequired || spAppOptions.length > 0"
            :extra="bindRowIsSpOpenid ? $t('payment.allocReceiver.form.openidTip') : undefined"
            :label="$t('payment.allocReceiver.form.spApp')"
            name="spAppId"
          >
            <a-select
              v-model:value="bindForm.spAppId"
              :loading="appLoading"
              :options="spAppOptions"
              option-filter-prop="label"
              :placeholder="$t('payment.allocReceiver.form.appPlaceholder')"
              show-search
            />
          </a-form-item>
          <!-- 子商户应用仅 PERSONAL_SUB_OPENID 时有意义, 其余类型隐藏 -->
          <a-form-item
            v-if="bindRowIsSubOpenid"
            :extra="$t('payment.allocReceiver.form.openidTip')"
            :label="$t('payment.allocReceiver.form.subApp')"
            name="subAppId"
          >
            <a-select
              v-model:value="bindForm.subAppId"
              :loading="appLoading"
              :options="subAppOptions"
              allow-clear
              option-filter-prop="label"
              :placeholder="$t('payment.allocReceiver.form.selectPlaceholder')"
              show-search
            />
          </a-form-item>
        </template>
        <!-- 绑定应用(支付宝直连) -->
        <a-form-item
          v-if="config?.appMode === 'alipay'"
          :label="$t('payment.allocReceiver.form.app')"
          name="appRefId"
        >
          <a-select
            v-model:value="bindForm.appRefId"
            :loading="appLoading"
            :options="appOptions"
            option-filter-prop="label"
            :placeholder="$t('payment.allocReceiver.form.appPlaceholder')"
            show-search
          />
        </a-form-item>
        <!-- 绑定应用(抖音) -->
        <a-form-item
          v-if="config?.appMode === 'douyin'"
          :extra="bindRowIsOpenid ? $t('payment.allocReceiver.form.openidTip') : undefined"
          :label="$t('payment.allocReceiver.form.app')"
          name="channelAppId"
        >
          <a-select
            v-model:value="bindForm.channelAppId"
            :loading="appLoading"
            :options="appOptions"
            option-filter-prop="label"
            :placeholder="$t('payment.allocReceiver.form.appPlaceholder')"
            show-search
          />
        </a-form-item>
      </a-form>
    </a-modal>

    <!-- 修改别名弹窗(纯本地备注, 不上送通道) -->
    <a-modal
      v-model:open="aliasVisible"
      :confirm-loading="aliasSaving"
      :title="$t('payment.allocReceiver.modal.aliasTitle')"
      :width="460"
      @ok="submitAlias"
    >
      <a-form class="mt-2" layout="vertical">
        <a-form-item
          :extra="$t('payment.allocReceiver.form.aliasTip')"
          :label="$t('payment.allocReceiver.form.alias')"
        >
          <a-input
            v-model:value="aliasValue"
            allow-clear
            :maxlength="50"
            :placeholder="$t('payment.allocReceiver.form.aliasPlaceholder')"
            show-count
          />
        </a-form-item>
      </a-form>
    </a-modal>

    <!-- 扫码获取接收方账号弹窗(微信/支付宝/抖音共用, 二维码 + 轮询回填) -->
    <a-modal
      :footer="null"
      :mask-closable="false"
      :open="scanVisible"
      :title="$t('payment.allocReceiver.modal.scanTitle')"
      centered
      width="440"
      @cancel="closeScanModal"
    >
      <div class="flex flex-col items-center py-4">
        <div v-if="scanAuthUrl.authUrl" class="rounded-lg border border-border p-4">
          <QrCode :margin="0" :value="scanAuthUrl.authUrl" :width="220" />
        </div>
        <a-spin v-else />
        <!-- 扫码提示(按授权通道区分) -->
        <div class="mt-4 text-center text-sm text-muted-foreground">
          {{ $t(`payment.allocReceiver.scanTip.${scanChannel}`) }}
        </div>
      </div>
    </a-modal>

    <!-- 查看详情弹窗(完整账号/应用/失败原因, 补偿列表列宽截断) -->
    <a-modal
      :footer="null"
      :open="viewVisible"
      :title="$t('payment.allocReceiver.modal.detailTitle')"
      :width="640"
      @cancel="viewVisible = false"
    >
      <a-descriptions v-if="viewRow" :column="2" bordered class="mt-2" size="small">
        <a-descriptions-item :label="$t('payment.allocReceiver.column.receiverType')">
          {{ typeText(viewRow.receiverType) }}
        </a-descriptions-item>
        <a-descriptions-item :label="$t('payment.allocReceiver.column.status')">
          <a-tag :color="STATUS_COLOR[viewRow.status ?? ''] ?? 'default'">
            {{ statusText(viewRow) }}
          </a-tag>
        </a-descriptions-item>
        <!-- 账号完整展示(openid 等长串不截断) -->
        <a-descriptions-item :label="$t('payment.allocReceiver.column.receiverAccount')" :span="2">
          <span class="break-all">{{ viewRow.receiverAccount || '-' }}</span>
        </a-descriptions-item>
        <a-descriptions-item :label="$t('payment.allocReceiver.column.receiverName')" :span="2">
          {{ viewRow.receiverName || '-' }}
        </a-descriptions-item>
        <!-- 别名(本地备注, 不上送通道) -->
        <a-descriptions-item :label="$t('payment.allocReceiver.form.alias')" :span="2">
          {{ viewRow.alias || '-' }}
        </a-descriptions-item>
        <!-- 分账关系(微信/抖音) -->
        <a-descriptions-item v-if="config?.hasRelation" :label="$t('payment.allocReceiver.column.relation')">
          {{ relationText(viewRow) }}
        </a-descriptions-item>
        <!-- 绑定应用(微信服务商: sp + sub 两档) -->
        <template v-if="config?.appMode === 'wechat-isv'">
          <a-descriptions-item :label="$t('payment.allocReceiver.form.spApp')">
            {{ viewRow.spAppId || '-' }}
          </a-descriptions-item>
          <a-descriptions-item v-if="viewRow.subAppId" :label="$t('payment.allocReceiver.form.subApp')">
            {{ viewRow.subAppId }}
          </a-descriptions-item>
        </template>
        <!-- 绑定应用(其余模式) -->
        <a-descriptions-item v-else-if="config && config.appMode !== 'none'" :label="$t('payment.allocReceiver.column.app')">
          {{ appLabel(viewRow) }}
        </a-descriptions-item>
        <a-descriptions-item :label="$t('payment.allocReceiver.column.bindTime')">
          {{ formatDateTime(viewRow.bindTime) || '-' }}
        </a-descriptions-item>
        <a-descriptions-item v-if="viewRow.unbindTime" :label="$t('payment.allocReceiver.column.unbindTime')">
          {{ formatDateTime(viewRow.unbindTime) }}
        </a-descriptions-item>
        <!-- 最近失败原因(绑定失败/解绑失败) -->
        <a-descriptions-item v-if="viewRow.errorMsg" :label="$t('payment.allocReceiver.detail.errorLabel')" :span="2">
          <span class="break-all text-red-500">{{ viewRow.errorMsg }}</span>
        </a-descriptions-item>
      </a-descriptions>
    </a-modal>
  </div>
</template>
