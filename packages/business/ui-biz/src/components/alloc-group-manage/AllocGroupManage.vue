<script lang="ts" setup>
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import type {
    AllocChannelMchOption,
    AllocGroupApiAdapter,
    AllocGroupChannelContext,
    AllocGroupResult,
  } from './types';

  import { computed, onMounted, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { productI18nMap } from '../../enums/payment/productEnum';
  import { useContextScope } from '../../hooks/use-context-scope';
  import { useActionColumnWidth } from '../../hooks/useActionColumnWidth';
  import { useMessage } from '../../hooks/useMessage';
  import { formatRatioPercent } from '../../utils/alloc-ratio';
  import { ChannelMerchantSelect } from '../channel';
  import { ContextScopeAlert } from '../context-scope-alert';
  import { MerchantSelect } from '../merchant-select';
  import { NameNoCell } from '../name-no-cell';
  import { PageTitleBar } from '../page-title-bar';
  import AllocGroupFormDrawer from './AllocGroupFormDrawer.vue';
  import AllocGroupMemberDrawer from './AllocGroupMemberDrawer.vue';

  defineOptions({ name: 'AllocGroupManage' });

  /**
   * 分账组管理(两端共用主体)
   *
   * 分账组 = 一组「已报备接收方 + 分账比例」的集合, 发起分账时可按组提交组号, 由后端按比例拆分金额。
   * 接口由各端适配器注入(运营端 /admin/alloc-group/*, 商户端 /mch/alloc-group/*);
   * 从通道商户工作台带 channelMchNo/mchNo 跳入时按上下文作用域锁定对应筛选(菜单直连保持全部可选)。
   */
  const props = withDefaults(
    defineProps<{
      /** 分账组接口适配器(各端注入) */
      adapter: AllocGroupApiAdapter;
      /**
       * 无历史时的返回兜底路径(通道子页壳页传入通道商户列表路由)
       *
       * 有历史时直接回来源页(工作台/索引列表); 直接打开子页 URL 无历史时跳到该列表页。
       */
      backPath?: string;
      /**
       * 通道上下文(通道商户工作台子页传入; 公共页不传)
       *
       * 传入后页头展示通道身份与服务商能力提示, 并隐藏已锁定的商户/通道商户筛选;
       * 组归属仍以 channelMchNo 为准, 不在此重复。
       */
      channelContext?: AllocGroupChannelContext;
      /**
       * 固定支付产品范围(通道子页注入)
       *
       * 单项时产品直接取该值, 不再依赖选中的通道商户反解; 多项(mock 的 mock_pay/mock_isv 共用子页)时
       * 仍按选中通道商户反解; 不传保持跨通道总览(共享页行为不变)。通道商户候选同步按此收窄。
       */
      fixedProducts?: string[];
      /**
       * 只读索引模式(两端公共分账组页)
       *
       * 公共页只读: 只做跨商户/跨通道查询、成员查看与「去维护」跳转,
       * 新建/编辑/删除/成员维护统一在通道商户工作台子页完成。
       */
      indexMode?: boolean;
      /** 只读模式(运营端全局台账): 隐藏新建/编辑/删除/成员维护, 仅保留查询与成员查看 */
      readonly?: boolean;
      /** 本页路由 path(上下文作用域按页签门控) */
      routePath?: string | string[];
      /** 是否展示所属商户列与筛选(运营端 true, 商户端登录态已限定商户) */
      showMerchant?: boolean;
    }>(),
    {
      backPath: undefined,
      channelContext: undefined,
      fixedProducts: () => [],
      indexMode: false,
      readonly: false,
      routePath: undefined,
      showMerchant: false,
    },
  );

  const { confirm, message } = useMessage();
  const route = useRoute();
  const router = useRouter();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  // 索引模式保留“成员查看 + 去维护”两个按钮, 需要比纯只读台账宽
  let actionWidthBase = 200;
  if (props.readonly) {
    actionWidthBase = 110;
  }
  if (props.indexMode) {
    actionWidthBase = 180;
  }
  const actionColumnWidth = useActionColumnWidth(actionWidthBase);

  const loading = ref(false);
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();
  const formDrawerRef = ref<InstanceType<typeof AllocGroupFormDrawer>>();
  const memberDrawerRef = ref<InstanceType<typeof AllocGroupMemberDrawer>>();

  const queryForm = ref<Record<string, any>>({});
  const pageConfig = ref({
    currentPage: 1,
    pageSize: 10,
    total: 0,
  });
  const tableData = ref<AllocGroupResult[]>([]);

  /** 通道商户候选(查询筛选、新建表单与成员抽屉的产品解析共用) */
  const channelMchOptions = ref<AllocChannelMchOption[]>([]);
  const channelMchLoading = ref(false);

  /** 新建前置的归属选择弹窗(公共菜单 / 无锁定子页共用) */
  const pickVisible = ref(false);
  const pickLoading = ref(false);
  const pickMchNo = ref<string>();
  const pickChannelMchNo = ref<string>();
  const pickOptions = ref<AllocChannelMchOption[]>([]);

  // 上下文作用域: URL 带 mchNo/channelMchNo 进入时锁定(通道商户工作台磁贴), 下级筛选保持可选;
  // 菜单直连(无上下文参数)保持全部可选; 页内不改 URL, 退出走 exitScope 新开页签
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
      pageConfig.value.currentPage = 1;
      queryPage();
    },
  });
  // 作用域状态取成顶层绑定: ComputedRef 嵌在普通对象上不会被模板自动解包; 行为方法统一经 scope 调用
  const { active, scopeText } = scope;

  /** 新建时锁定带入的商户/通道商户(上下文作用域内不允许选到锁定范围之外) */
  const lockedMchNo = computed(() => scope.lockedValues.value.mchNo ?? '');
  const lockedChannelMchNo = computed(() => scope.lockedValues.value.channelMchNo ?? '');

  /** 商户选择器加载器(运营端必传; 商户端不展示商户字段, 兜底空集合避免绑定 undefined) */
  const merchantLoader = computed(
    () => props.adapter.merchantLoader ?? (() => Promise.resolve({ records: [], total: 0 })),
  );

  /** 支付产品展示名(无产品时返回空, 由 NameNoCell 只展示通道商户号) */
  function productLabel(product?: string): string {
    if (!product) {
      return '';
    }
    const i18nKey = productI18nMap[product];
    return i18nKey ? $t(i18nKey) : product;
  }

  /** 固定单产品(通道子页只固定一个产品时直接决定产品, 多项时留空走通道商户反解) */
  const fixedProduct = computed(() => (props.fixedProducts.length === 1 ? (props.fixedProducts[0] ?? '') : ''));

  /** 是否通道商户工作台子页(页头返回与筛选收敛只在子页生效, 公共页保持原样) */
  const channelScoped = computed(() => !!props.channelContext);

  /** 只读视图(只读台账或只读索引): 隐藏所有写入口, 成员抽屉只查看 */
  const viewOnly = computed(() => props.readonly || props.indexMode);

  /** 通道子页标题(菜单 i18n_key 在路由 meta.title, 渲染层二次翻译; 已是文案时直接使用) */
  const channelPageTitle = computed(() => {
    const title = route.meta?.title;
    if (typeof title !== 'string' || !title) {
      return '';
    }
    return title.includes('.') ? $t(title) : title;
  });

  /** 产品 → 通道商户工作台分账组子页(索引页“去维护”按产品反解通道与模式) */
  const GROUP_MAINTENANCE_ROUTE: Record<string, string> = {
    alipay: '/payment/channel/alipay/direct/alloc-group',
    alipay_isv: '/payment/channel/alipay/isv/alloc-group',
    douyin_pay: '/payment/channel/douyin/direct/alloc-group',
    mock_isv: '/payment/channel/mock/direct/alloc-group',
    mock_pay: '/payment/channel/mock/direct/alloc-group',
    wechat_isv: '/payment/channel/wechat/isv/alloc-group',
    wechat_pay: '/payment/channel/wechat/direct/alloc-group',
  };

  /** 页头生效的通道商户(锁定值优先, 未锁定时取页内筛选) */
  const contextChannelMchNo = computed(
    () => lockedChannelMchNo.value || String(queryForm.value.channelMchNo ?? ''),
  );

  /** 通道商户展示名(候选未加载到时回退通道商户号) */
  const channelMchName = computed(() => {
    const option = channelMchOptions.value.find((item) => item.channelMchNo === contextChannelMchNo.value);
    return option?.channelMerchantName || contextChannelMchNo.value;
  });

  /**
   * 返回上级页
   *
   * 来源可能是通道商户工作台, 也可能是分账组索引列表; 有历史时回来源页(工作台路由要求通道商户主键 id,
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

  /** 通道商户候选是否落在本页固定产品范围内(未传固定产品时全量保留) */
  function matchFixedProduct(option: AllocChannelMchOption): boolean {
    if (props.fixedProducts.length === 0) {
      return true;
    }
    return props.fixedProducts.includes(option.product ?? '');
  }

  /** 行内通道商户的支付产品(固定单产品优先, 否则按通道商户号反解) */
  function rowProduct(channelMchNo?: string): string {
    if (fixedProduct.value) {
      return fixedProduct.value;
    }
    return channelMchOptions.value.find((option) => option.channelMchNo === channelMchNo)?.product || '';
  }

  /**
   * 加载通道商户候选(只含支持分账的产品, 适配器已过滤)
   *
   * 返回 false 表示请求期间商户又变了(旧响应作废, 由最新一次加载收敛);
   * 手动选中的通道商户不在新候选内时清空(上下文锁定值保留, 只影响回显);
   * 通道子页按固定产品再收窄候选(适配器只保证产品在支持范围内, 具体通道由本页决定)。
   */
  function loadChannelMchOptions(): Promise<boolean> {
    channelMchLoading.value = true;
    const mchNo = queryForm.value.mchNo ? String(queryForm.value.mchNo) : undefined;
    return props.adapter
      .loadChannelMchOptions(mchNo)
      .then((list) => {
        const latestMchNo = queryForm.value.mchNo ? String(queryForm.value.mchNo) : undefined;
        if (latestMchNo !== mchNo) {
          return false;
        }
        channelMchOptions.value = (list || []).filter((option) => matchFixedProduct(option));
        const current = queryForm.value.channelMchNo ? String(queryForm.value.channelMchNo) : '';
        if (
          current &&
          !lockedChannelMchNo.value &&
          !channelMchOptions.value.some((option) => option.channelMchNo === current)
        ) {
          queryForm.value.channelMchNo = undefined;
        }
        return true;
      })
      .catch(() => {
        const latestMchNo = queryForm.value.mchNo ? String(queryForm.value.mchNo) : undefined;
        if (latestMchNo === mchNo) {
          channelMchOptions.value = [];
        }
        return false;
      })
      .finally(() => {
        channelMchLoading.value = false;
      });
  }

  /**
   * 分页查询分账组
   */
  function queryPage() {
    loading.value = true;
    props.adapter
      .page({
        pageNo: pageConfig.value.currentPage,
        pageSize: pageConfig.value.pageSize,
        ...queryForm.value,
      })
      .then((res) => {
        tableData.value = res.records || [];
        pageConfig.value.total = Number(res.total) || 0;
      })
      .catch(() => {
        tableData.value = [];
        pageConfig.value.total = 0;
      })
      .finally(() => {
        loading.value = false;
      });
  }

  /**
   * 重置: 锁定态只清可选字段(不退出作用域)
   */
  function resetQuery() {
    scope.resetQuery();
    pageConfig.value.currentPage = 1;
    loadChannelMchOptions();
    queryPage();
  }

  function handleQuery() {
    pageConfig.value.currentPage = 1;
    queryPage();
  }

  function handlePageChange({ currentPage, pageSize }: { currentPage: number; pageSize: number }) {
    pageConfig.value.currentPage = currentPage;
    pageConfig.value.pageSize = pageSize;
    queryPage();
  }

  // 商户筛选变化: 通道商户候选收窄并按新商户重查(父级变化后保持筛选条与表格口径一致)
  watch(
    () => queryForm.value.mchNo,
    () => {
      loadChannelMchOptions().then((applied) => {
        if (!applied) {
          return;
        }
        pageConfig.value.currentPage = 1;
        queryPage();
      });
    },
  );

  // 通道商户变化: 运营端未锁定商户时带出归属商户(与分账接收方页同口径, 供筛选与新建表单复用)
  watch(
    () => queryForm.value.channelMchNo,
    (value) => {
      if (!props.showMerchant || lockedMchNo.value) {
        return;
      }
      const next = value ? String(value) : '';
      if (!next) {
        return;
      }
      const option = channelMchOptions.value.find((item) => item.channelMchNo === next);
      if (option?.mchNo && queryForm.value.mchNo !== option.mchNo) {
        queryForm.value.mchNo = option.mchNo;
      }
    },
  );

  /**
   * 打开新建抽屉
   *
   * 工作台带锁定参数进入时归属已确定, 直接开抽屉; 公共菜单与无锁定子页先选归属通道商户。
   */
  function handleCreate() {
    if (lockedChannelMchNo.value) {
      formDrawerRef.value?.openCreate({
        channelMchNo: lockedChannelMchNo.value,
        mchNo: lockedMchNo.value || undefined,
        product:
          fixedProduct.value ||
          channelMchOptions.value.find((option) => option.channelMchNo === lockedChannelMchNo.value)
            ?.product,
      });
      return;
    }
    openPickChannelMch();
  }

  /** 加载归属选择弹窗的通道商户候选(按固定产品收窄, 选商户时按商户收窄) */
  function loadPickOptions() {
    pickLoading.value = true;
    props.adapter
      .loadChannelMchOptions(pickMchNo.value)
      .then((list) => {
        pickOptions.value = (list || []).filter((option) => matchFixedProduct(option));
      })
      .catch(() => {
        pickOptions.value = [];
      })
      .finally(() => {
        pickLoading.value = false;
      });
  }

  /** 打开归属选择弹窗(公共菜单新建 / 子页无锁定参数) */
  function openPickChannelMch() {
    pickMchNo.value = undefined;
    pickChannelMchNo.value = undefined;
    pickOptions.value = [];
    pickVisible.value = true;
    loadPickOptions();
  }

  /** 弹窗内切换商户: 通道商户候选按商户重载并清空已选 */
  function handlePickMchChange() {
    pickChannelMchNo.value = undefined;
    loadPickOptions();
  }

  /** 弹窗内选中通道商户 */
  function handlePickChannelChange(value?: string) {
    pickChannelMchNo.value = value;
  }

  /** 弹窗确认: 归属确定后打开同一个表单抽屉(抽屉内不再有第二套归属控件) */
  function handlePickConfirm() {
    const channelMchNo = pickChannelMchNo.value;
    if (!channelMchNo) {
      message.warning($t('payment.allocGroup.message.selectChannelMch'));
      return;
    }
    const picked = pickOptions.value.find((option) => option.channelMchNo === channelMchNo);
    const mchNo = pickMchNo.value || picked?.mchNo;
    pickVisible.value = false;
    formDrawerRef.value?.openCreate({ channelMchNo, mchNo, product: picked?.product });
  }

  /**
   * 打开编辑抽屉(归属只读, 名称与成员可改)
   */
  function handleEdit(row: AllocGroupResult) {
    formDrawerRef.value?.openEdit(row, rowProduct(row.channelMchNo));
  }

  /**
   * 打开成员配置(独立成员抽屉: 可维护时按批量覆盖保存, 只读态仅查看成员与合计)
   */
  function handleMemberConfig(row: AllocGroupResult) {
    memberDrawerRef.value?.open(row, rowProduct(row.channelMchNo));
  }

  /**
   * 去维护: 跳转到该组所属通道商户的工作台子页
   *
   * 索引页只读, 新建/编辑/成员/删除都在子页完成; 产品由通道商户号反解,
   * 反解失败(通道商户候选超出全局加载上限)时提示从工作台进入。
   */
  function handleMaintain(row: AllocGroupResult) {
    const path = GROUP_MAINTENANCE_ROUTE[rowProduct(row.channelMchNo)];
    if (!path) {
      message.warning($t('payment.allocGroup.message.maintainUnavailable'));
      return;
    }
    const query: Record<string, string> = { channelMchNo: row.channelMchNo ?? '' };
    // 运营端带上归属商户, 商户端由登录态限定不重复传
    if (props.showMerchant && row.mchNo) {
      query.mchNo = row.mchNo;
    }
    router.push({ path, query });
  }

  /**
   * 删除分账组
   */
  function handleDelete(row: AllocGroupResult) {
    confirm({
      title: $t('payment.allocGroup.confirm.deleteTitle'),
      content: $t('payment.allocGroup.confirm.deleteContent', { name: row.name || row.groupNo }),
      okText: $t('payment.allocGroup.action.delete'),
      cancelText: $t('payment.allocGroup.action.cancel'),
      okButtonProps: { danger: true },
      onOk() {
        return props.adapter.remove(row.id!).then(() => {
          message.success($t('payment.allocGroup.message.deleteSuccess'));
          queryPage();
        });
      },
    });
  }

  onMounted(() => {
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    loadChannelMchOptions();
    // URL 上下文(mchNo/channelMchNo)预置已由 useContextScope 在 setup 阶段完成, 这里只发起首次查询
    queryPage();
  });
</script>

<template>
  <div class="list-page-compact">
    <!-- 公共页: 上下文提示条保持原有形态 -->
    <div v-if="active && !channelScoped" class="mb-4">
      <ContextScopeAlert
        :action-text="$t('payment.allocGroup.contextScope.showAll')"
        @show-all="scope.exitScope()"
      >
        {{ $t('payment.allocGroup.contextScope.alert', { scope: scopeText }) }}
      </ContextScopeAlert>
    </div>

    <!-- 公共页查询卡(子页只有关键词, 并入表格卡顶部, 不再单独占一张空卡) -->
    <a-card v-if="!channelScoped">
      <a-form layout="inline" class="!mb-0">
        <a-form-item v-if="showMerchant && !hideMerchantFilter" :label="$t('payment.allocGroup.query.merchant')">
          <MerchantSelect
            v-model="queryForm.mchNo"
            :disabled="!!lockedMchNo"
            :loader="merchantLoader"
            :placeholder="$t('payment.allocGroup.query.selectPlaceholder')"
            style="width: 240px"
          />
        </a-form-item>
        <a-form-item v-if="!hideChannelMchFilter" :label="$t('payment.allocGroup.query.channelMch')">
          <ChannelMerchantSelect
            v-model:value="queryForm.channelMchNo"
            :disabled="!!lockedChannelMchNo || channelMchLoading"
            :options="channelMchOptions"
            :placeholder="$t('payment.allocGroup.query.selectPlaceholder')"
            style="width: 300px"
          />
        </a-form-item>
        <a-form-item :label="$t('payment.allocGroup.query.keyword')">
          <a-input
            v-model:value="queryForm.keyword"
            allow-clear
            :placeholder="$t('payment.allocGroup.query.keywordPlaceholder')"
            style="width: 240px"
            @press-enter="handleQuery"
          />
        </a-form-item>
        <a-form-item>
          <a-space>
            <a-button type="primary" @click="handleQuery">{{ $t('payment.allocGroup.action.query') }}</a-button>
            <a-button @click="resetQuery">{{ $t('payment.allocGroup.action.reset') }}</a-button>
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
        <!-- 子页查询行: 上下文已锁定, 只剩组名称/组号关键字 -->
        <a-form v-if="channelScoped" layout="inline" class="!mb-3">
          <a-form-item :label="$t('payment.allocGroup.query.keyword')">
            <a-input
              v-model:value="queryForm.keyword"
              allow-clear
              :placeholder="$t('payment.allocGroup.query.keywordPlaceholder')"
              style="width: 240px"
              @press-enter="handleQuery"
            />
          </a-form-item>
          <a-form-item>
            <a-space>
              <a-button type="primary" @click="handleQuery">{{ $t('payment.allocGroup.action.query') }}</a-button>
              <a-button @click="resetQuery">{{ $t('payment.allocGroup.action.reset') }}</a-button>
            </a-space>
          </a-form-item>
        </a-form>
        <vxe-toolbar ref="xToolbar" custom refresh :refresh-options="{ queryMethod: queryPage }">
          <template #buttons>
            <a-button v-if="!viewOnly" type="primary" @click="handleCreate">
              {{ $t('payment.allocGroup.action.create') }}
            </a-button>
          </template>
        </vxe-toolbar>
        <vxe-table
          ref="xTable"
          :row-config="{ keyField: 'id' }"
          :data="tableData"
          :loading="loading"
          :empty-text="$t('payment.allocGroup.empty')"
        >
          <vxe-column type="seq" :title="$t('payment.allocGroup.column.seq')" width="60" align="center" />
          <vxe-column field="name" :title="$t('payment.allocGroup.column.name')" :min-width="240" show-overflow>
            <template #default="{ row }">
              <a v-if="!viewOnly" class="vben-link" @click="handleEdit(row)">
                <NameNoCell :name="row.name" :no="row.groupNo" />
              </a>
              <NameNoCell v-else :name="row.name" :no="row.groupNo" />
            </template>
          </vxe-column>
          <!-- 所属商户/通道商户在子页里由上下文固定, 不再占列; 公共页照常展示 -->
          <vxe-column v-if="showMerchant && !channelScoped" field="mchNo" :title="$t('payment.allocGroup.column.mchNo')" :min-width="150" show-overflow>
            <template #default="{ row }">{{ row.mchNo || '-' }}</template>
          </vxe-column>
          <vxe-column v-if="!channelScoped" field="channelMchNo" :title="$t('payment.allocGroup.column.channelMchNo')" :min-width="240" show-overflow>
            <template #default="{ row }">
              <NameNoCell :name="productLabel(rowProduct(row.channelMchNo))" :no="row.channelMchNo" />
            </template>
          </vxe-column>
          <vxe-column field="memberCount" :title="$t('payment.allocGroup.column.memberCount')" :min-width="90" align="center">
            <template #default="{ row }">{{ row.memberCount ?? 0 }}</template>
          </vxe-column>
          <vxe-column field="totalRatio" :title="$t('payment.allocGroup.column.totalRatio')" :min-width="100" align="center">
            <template #default="{ row }">{{ formatRatioPercent(row.totalRatio) }}</template>
          </vxe-column>
          <vxe-column
            field="updateTime"
            :title="$t('payment.allocGroup.column.updateTime')"
            :min-width="160"
            formatter="formatDateTime"
          />
          <vxe-column fixed="right" :width="actionColumnWidth" :show-overflow="false" :title="$t('payment.allocGroup.column.action')">
            <template #default="{ row }">
              <a-space :size="2">
                <template #separator>
                  <a-divider type="vertical" />
                </template>
                <a-button type="link" size="small" @click="handleMemberConfig(row)">
                  {{
                    viewOnly
                      ? $t('payment.allocGroup.action.memberView')
                      : $t('payment.allocGroup.action.memberConfig')
                  }}
                </a-button>
                <a-button v-if="indexMode" type="link" size="small" @click="handleMaintain(row)">
                  {{ $t('payment.allocGroup.action.maintain') }}
                </a-button>
                <template v-if="!viewOnly">
                  <a-button type="link" size="small" @click="handleEdit(row)">
                    {{ $t('payment.allocGroup.action.edit') }}
                  </a-button>
                  <a-button danger type="link" size="small" @click="handleDelete(row)">
                    {{ $t('payment.allocGroup.action.delete') }}
                  </a-button>
                </template>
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

    <!-- 新建前置: 归属通道商户选择(公共菜单新建 / 无锁定子页共用) -->
    <a-modal
      v-model:open="pickVisible"
      :width="560"
      destroy-on-hidden
      :title="$t('payment.allocGroup.form.pickTitle')"
    >
      <div class="text-xs leading-5 text-muted-foreground">
        {{ $t('payment.allocGroup.form.pickHint') }}
      </div>
      <div v-if="showMerchant" class="mt-4">
        <div class="mb-1 text-xs text-muted-foreground">
          {{ $t('payment.allocGroup.query.merchant') }}
        </div>
        <MerchantSelect
          v-model="pickMchNo"
          :loader="merchantLoader"
          :placeholder="$t('payment.allocGroup.query.selectPlaceholder')"
          @change="handlePickMchChange"
        />
      </div>
      <div class="mt-4">
        <div class="mb-1 text-xs text-muted-foreground">
          <span class="text-red-500">*</span>
          {{ $t('payment.allocGroup.form.channelMch') }}
        </div>
        <ChannelMerchantSelect
          :value="pickChannelMchNo"
          :disabled="pickLoading"
          :options="pickOptions"
          :placeholder="$t('payment.allocGroup.form.channelMchPlaceholder')"
          @change="handlePickChannelChange"
        />
      </div>
      <template #footer>
        <a-button @click="pickVisible = false">{{ $t('payment.allocGroup.action.cancel') }}</a-button>
        <a-button type="primary" :disabled="!pickChannelMchNo" @click="handlePickConfirm">
          {{ $t('payment.allocGroup.action.next') }}
        </a-button>
      </template>
    </a-modal>

    <AllocGroupFormDrawer
      ref="formDrawerRef"
      :adapter="adapter"
      :fixed-products="fixedProducts"
      @saved="queryPage"
    />

    <AllocGroupMemberDrawer
      ref="memberDrawerRef"
      :adapter="adapter"
      :readonly="viewOnly"
      @changed="queryPage"
    />
  </div>
</template>
