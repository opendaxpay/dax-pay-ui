<script lang="ts" setup>
  import { type Component, computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { PageTitleBar } from '@daxpay/ui-biz/components/page-title-bar';
  import {
    type WorkbenchTile,
    WorkbenchTileGrid,
    type WorkbenchTileGroup,
  } from '@daxpay/ui-biz/components/workbench-tile';
  import { useDynamicTabTitle } from '@daxpay/ui-biz/hooks/useDynamicTabTitle';

  import {
    ChannelMerchantApi,
    type ChannelMerchantResult,
  } from '#/api/payment/global/channel-merchant/channel-merchant.api';
  import RouteQueryMissingState from '#/components/route/RouteQueryMissingState.vue';
  import { PermCodes } from '#/constants/perm-codes';
  import { ProductEnum, productI18nMap, productNameMap } from '#/enums/payment';
  import { useDeleteConfirm } from '#/hooks/useDeleteConfirm';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';
  import { normalizeRouteQueryValue, useRequiredRouteQuery } from '#/hooks/useRequiredRouteQuery';
  import ComplaintSyncModal from '#/views/payment/order/components/ComplaintSyncModal.vue';
  import { setPendingComplaintSyncTask } from '#/views/payment/order/composables/useComplaintSyncFocus';
  import { getProductConsole, supportsComplaint } from '#/views/payment/shared/productConsoleRegistry';

  import ChannelMerchantGlobalReferenceDrawer from '../../channel-merchant-global/ChannelMerchantReferenceDrawer.vue';
  import ChannelMerchantReferenceDrawer from '../ChannelMerchantReferenceDrawer.vue';

  defineOptions({ name: 'ChannelMerchantDetailDispatch' });

  /** 通道商户工作台组件由产品能力注册表统一提供(见 productConsoleRegistry) */

  /** 银联商务系列产品的页头标题 key */
  const UMS_MANAGE_TITLE_KEY = 'payment.channel.umsManage.manageTitle';

  /**
   * 支付产品 → 管理页头标题 i18n key 映射表(缺省回退 manageTitleDefault)
   * 单一事实源: 改标题文案仅需在此调整
   */
  const pageTitleI18nKeyMap: Record<string, string> = {
    [ProductEnum.ALIPAY]: 'payment.merchant.channelMerchant.manageTitleAlipayDirect',
    [ProductEnum.ALIPAY_ISV]: 'payment.merchant.channelMerchant.manageTitleAlipay',
    [ProductEnum.WECHAT_ISV]: 'payment.merchant.channelMerchant.manageTitleWechat',
    [ProductEnum.WECHAT_PAY]: 'payment.merchant.channelMerchant.manageTitleWechatDirect',
    [ProductEnum.DOUYIN_PAY]: 'payment.channel.douyinManage.manageTitle',
    [ProductEnum.LAKALA_PAY]: 'payment.channel.lakalaIsv.manageTitle',
    [ProductEnum.ADA_PAY]: 'payment.channel.adapayManage.manageTitle',
    [ProductEnum.HKRT_PAY]: 'payment.channel.hkrtIsv.manageTitle',
    [ProductEnum.LESHUA_PAY]: 'payment.channel.leshuaIsv.manageTitle',
    [ProductEnum.DOUGONG_PAY]: 'payment.channel.dougongIsv.manageTitle',
    [ProductEnum.VBILL_PAY]: 'payment.channel.vbillIsv.manageTitle',
    [ProductEnum.FUYOU_PAY]: 'payment.channel.fuyouIsv.manageTitle',
    [ProductEnum.FUYOU_DIRECT]: 'payment.channel.fuyouDirect.manageTitle',
    [ProductEnum.HM_PAY]: 'payment.channel.hmpayIsv.manageTitle',
    [ProductEnum.UNION_PAY]: 'payment.channel.unionManage.manageTitle',
    [ProductEnum.STRIPE_PAY]: 'payment.channel.stripeManage.manageTitle',
    [ProductEnum.SHENG_ISV]: 'payment.channel.shengIsv.isvManageTitle',
    [ProductEnum.SHENG_PAY]: 'payment.channel.shengIsv.manageTitle',
    // 易支付
    [ProductEnum.EASY_PAY]: 'payment.channel.easypay.manageTitle',
    // 易宝
    [ProductEnum.YEE_PAY]: 'payment.channel.yeepay.manageTitle',
    // 银联商务家族共用同一标题
    [ProductEnum.UMS_QRCODE]: UMS_MANAGE_TITLE_KEY,
    [ProductEnum.UMS_JSAPI]: UMS_MANAGE_TITLE_KEY,
    [ProductEnum.UMS_APP]: UMS_MANAGE_TITLE_KEY,
    [ProductEnum.UMS_MINI]: UMS_MANAGE_TITLE_KEY,
    [ProductEnum.UMS_H5]: UMS_MANAGE_TITLE_KEY,
    [ProductEnum.UMS_BARCODE]: UMS_MANAGE_TITLE_KEY,
    // 模拟通道: 直连/服务商分别用各自的页头标题
    [ProductEnum.MOCK_PAY]: 'payment.channel.mock.manageTitle',
    [ProductEnum.MOCK_ISV]: 'payment.channel.mock.manageTitleIsv',
  };

  /** 标题回退 key */
  const DEFAULT_TITLE_KEY = 'payment.merchant.channelMerchant.manageTitleDefault';

  const route = useRoute();
  const router = useRouter();
  const { message: msg } = useMessage();
  const { openDeleteConfirm } = useDeleteConfirm();
  const { hasPermission } = usePermission();

  /** 独立入口判别(全局通道商户列表进入): 返回/兜底落点切到全局列表, 使高亮与入口菜单一致 */
  const isGlobalEntry = computed(() => route.path === '/payment/global/channel-merchant/detail-global');

  // 本组件占用的路由在 setup 时捕获: 本页被 keep-alive 缓存后切到别的页面, 不被其他页面的 query 触发(防串页)
  const ownedPath = route.path;

  const routeContext = useRequiredRouteQuery({
    keys: ['mchNo', 'id'],
    messageKey: computed(() => {
      if (!normalizeRouteQueryValue(route.query.mchNo)) {
        return 'payment.common.route.missingMchNo';
      }
      return 'payment.merchant.channelMerchant.missingId';
    }),
    fallbackPath: computed(() => {
      // 独立入口(全局通道商户列表): 兜底回全局列表
      if (isGlobalEntry.value) {
        return '/payment/global/channel-merchants';
      }
      const no = normalizeRouteQueryValue(route.query.mchNo);
      return no ? { path: '/payment/global/channel-merchant', query: { mchNo: no } } : '/payment/merchant';
    }),
  });
  // 模板不解包普通对象, 必须解构为顶层绑定, 否则缺参占位恒不渲染
  const { isValid: routeValid } = routeContext;

  const mchNo = ref('');
  const channelMerchantId = ref('');
  const product = ref('');
  const channelMerchant = ref<ChannelMerchantResult>({});
  const loading = ref(false);
  // 页签标题动态化为「{通道商户名} · 通道商户管理」(页头标题随产品变化, 页签用通用功能名)
  const { setTabObjectTitle } = useDynamicTabTitle($t(DEFAULT_TITLE_KEY));

  /** product 优先取路由(可选), 缺失时用详情反查回填 */
  const resolvedProduct = computed(() => product.value || channelMerchant.value.product || '');

  /** 当前激活的管理组件(由 resolvedProduct 查表得到; 未匹配时为 undefined → 渲染 a-empty 兜底) */
  const activeComponent = shallowRef<Component>();
  const activeRef = ref<{
    init: (mchNo: string, channelMchNo: string, channelMerchant: ChannelMerchantResult) => void;
  }>();
  /** 待执行的 init 参数(异步组件加载完成后消费, 保证 init 不在组件挂载前空跑) */
  const pendingInit = ref<null | {
    channelMchNo: string;
    channelMerchant: ChannelMerchantResult;
    mchNo: string;
  }>(null);
  /**
   * 面板是否已就绪(异步组件挂载完成, 或确认产品无管理组件)
   * 危险操作区与面板共用此门控: 两者同帧出现, 避免静态的危险操作先渲染、面板后到再把它顶开
   */
  const panelSettled = ref(false);

  /** 引用明细抽屉开关(工作台磁贴入口) */
  const referenceDrawerOpen = ref(false);

  /** 同步投诉弹窗开关(锁定当前通道商户, 与投诉子页的「立即同步」共用同一弹窗) */
  const syncModalOpen = ref(false);

  // 同步投诉弹窗的锁定对象(当前通道商户)
  const syncLock = computed(() => {
    const record = channelMerchant.value;
    const channelMchNo = record.channelMchNo || '';
    if (!channelMchNo) return undefined;
    return {
      channelMchName: record.channelMerchantName || channelMchNo,
      channelMchNo,
      mchNo: mchNo.value || record.mchNo,
    };
  });

  /**
   * 引用明细抽屉组件: 按入口选择对应 API 的实现
   * (商户维度入口走 /admin/merchant/... 端点, 全局独立入口走 /admin/channel/... 端点, 两组件 props 同构)
   */
  const referenceDrawerComponent = computed(() =>
    isGlobalEntry.value ? ChannelMerchantGlobalReferenceDrawer : ChannelMerchantReferenceDrawer,
  );

  /** 按当前产品解析页头标题 */
  const pageTitle = computed(() => $t(pageTitleI18nKeyMap[resolvedProduct.value] ?? DEFAULT_TITLE_KEY));

  /** 银联商务产品类型展示名称(多产品共页时区分具体产品) */
  const productTypeName = computed(() => {
    const p = channelMerchant.value.product;
    if (!p) return '';
    const i18nKey = productI18nMap[p];
    if (i18nKey) {
      return $t(i18nKey);
    }
    return productNameMap[p] || p;
  });

  /** 加载通道商户公共信息 */
  function loadChannelMerchant() {
    if (!channelMerchantId.value) {
      return;
    }
    loading.value = true;
    ChannelMerchantApi.findById(channelMerchantId.value)
      .then(({ data }) => {
        if (data) {
          channelMerchant.value = data;
          // 页签标题动态化为「{通道商户名} · 通道商户管理」(名字超长由页签栏截断)
          setTabObjectTitle(data.channelMerchantName || '');
          // product 缺失时用详情回填
          if (!product.value && data.product) {
            product.value = data.product;
          }
        }
      })
      .finally(() => {
        loading.value = false;
        // 详情未返回通道商户号(数据缺失/请求失败) → 按不支持处理, 空态与危险操作区一起出现, 避免一直转圈
        if (!channelMerchant.value.channelMchNo) {
          activeComponent.value = undefined;
          panelSettled.value = true;
        }
      });
  }

  /** 返回通道商户列表(独立入口回全局列表, 商户上下文回商户维度列表) */
  function goBack() {
    if (isGlobalEntry.value) {
      router.push('/payment/global/channel-merchants');
      return;
    }
    router.push({
      path: '/payment/global/channel-merchant',
      query: { mchNo: mchNo.value },
    });
  }

  /**
   * 删除通道商户（强确认：用户必须输入通道商户名称匹配才能确认，成功后返回通道商户列表）
   */
  function handleDeleteChannelMerchant() {
    const record = channelMerchant.value;
    if (!record.id) {
      return;
    }
    openDeleteConfirm({
      name: record.channelMerchantName || '',
      verificationText: record.channelMerchantName || '',
      title: $t('payment.merchant.channelMerchant.confirmDeleteOk'),
      descriptionKey: 'payment.merchant.channelMerchant.confirmDeleteDesc',
      onConfirm: () =>
        ChannelMerchantApi.delete(record.id!).then(() => {
          msg.success($t('payment.merchant.channelMerchant.deleteSuccess'));
          goBack();
        }),
    });
  }

  /**
   * 同步该通道商户近 7 天投诉
   *
   * 打开锁定当前通道商户的同步弹窗(与投诉子页共用), 确认后在弹窗内提交;
   * 提交成功由 handleComplaintSynced 跳投诉子页并定位本轮同步记录。
   */
  function handleSyncComplaint() {
    syncModalOpen.value = true;
  }

  /**
   * 同步提交成功: 任务号走内存中转(不进 URL), 跳该通道商户的投诉子页
   *
   * 任务号放 URL 会让投诉页的页签 key 变化、重建页面实例; 目标页打开同步记录后清除标记。
   */
  function handleComplaintSynced(taskId: string) {
    const record = channelMerchant.value;
    if (!record.channelMchNo) {
      return;
    }
    setPendingComplaintSyncTask(record.channelMchNo, taskId);
    router.push({
      path: '/trade/complaint/channel',
      query: {
        mchNo: mchNo.value || record.mchNo || '',
        channelMchNo: record.channelMchNo,
        channelMchName: record.channelMerchantName || record.channelMchNo,
      },
    });
  }

  /**
   * 查看该通道商户的投诉工单
   *
   * 跳投诉工单锁定子页, 带上通道商户上下文(与产品面板「投诉工单」磁贴同一落点)。
   */
  function handleViewComplaint() {
    const record = channelMerchant.value;
    if (!record.channelMchNo) {
      return;
    }
    router.push({
      path: '/trade/complaint/channel',
      query: {
        mchNo: mchNo.value || record.mchNo || '',
        channelMchNo: record.channelMchNo,
        channelMchName: record.channelMerchantName || record.channelMchNo,
      },
    });
  }

  /**
   * 其他操作分组: 引用明细 + 查看/同步投诉
   *
   * 从通道商户列表操作列移入工作台磁贴(列表只保留「管理」), 与上方各通道功能分组同款几何。
   */
  const actionGroups = computed<WorkbenchTileGroup[]>(() => {
    const cards: WorkbenchTile[] = [
      {
        key: 'reference',
        title: $t('payment.merchant.channelMerchant.referenceDrawerTitle'),
        icon: 'ant-design:link-outlined',
        description: $t('payment.merchant.channelMerchant.cardReferenceDesc'),
      },
    ];
    // 查看投诉: 跳该通道商户的投诉工单子页, 需投诉查看权限
    if (hasPermission(PermCodes.Trade.Complaint.VIEW)) {
      cards.push({
        key: 'viewComplaint',
        title: $t('payment.order.complaint.title'),
        icon: 'ant-design:message-outlined',
        description: $t('payment.order.complaint.cardDesc'),
      });
    }
    // 同步投诉: 仅通道已接入投诉(注册了投诉策略)的产品显示, 需投诉管理权限
    if (hasPermission(PermCodes.Trade.Complaint.MANAGE) && supportsComplaint(resolvedProduct.value)) {
      cards.push({
        key: 'syncComplaint',
        title: $t('payment.order.complaint.sync.rowSync.title'),
        icon: 'ant-design:sync-outlined',
        description: $t('payment.merchant.channelMerchant.cardSyncComplaintDesc'),
      });
    }
    return [
      {
        group: $t('payment.merchant.channelMerchant.groupOther'),
        color: 'blue',
        cards,
      },
    ];
  });

  /** 其他操作磁贴点击分发 */
  function handleActionSelect(key: string) {
    if (key === 'reference') {
      referenceDrawerOpen.value = true;
      return;
    }
    if (key === 'viewComplaint') {
      handleViewComplaint();
      return;
    }
    if (key === 'syncComplaint') {
      handleSyncComplaint();
    }
  }

  /**
   * 危险操作分组: 复用工作台磁贴网格渲染, 与通道管理组件内的功能分组共用同一套网格几何(220px 轨道 + 同 gap),
   * 避免另写一套 grid 后与功能卡片左边缘错位; 删除入口从列表操作列移入此处, 权限在模板侧按 MANAGE 门控
   */
  const dangerGroups = computed<WorkbenchTileGroup[]>(() => [
    {
      group: $t('payment.merchant.channelMerchant.groupDanger'),
      color: 'red',
      cards: [
        {
          key: 'deleteChannelMerchant',
          title: $t('payment.merchant.channelMerchant.cardDelete'),
          icon: 'ant-design:delete-outlined',
          description: $t('payment.merchant.channelMerchant.cardDeleteDesc'),
          danger: true,
        },
      ],
    },
  ]);

  /** 危险操作卡片点击(网格卡片按 key 分发) */
  function handleDangerSelect(key: string) {
    if (key === 'deleteChannelMerchant') {
      handleDeleteChannelMerchant();
    }
  }

  /** 触发当前激活组件的 init */
  function runPendingInit() {
    const inst = activeRef.value;
    const params = pendingInit.value;
    if (!inst || !params) {
      return;
    }
    pendingInit.value = null;
    inst.init(params.mchNo, params.channelMchNo, params.channelMerchant);
  }

  /** 是否为银联商务系列产品(用于页头产品类型标签展示) */
  function isUmsProduct(p: string) {
    return (
      p === ProductEnum.UMS_QRCODE ||
      p === ProductEnum.UMS_JSAPI ||
      p === ProductEnum.UMS_APP ||
      p === ProductEnum.UMS_MINI ||
      p === ProductEnum.UMS_H5 ||
      p === ProductEnum.UMS_BARCODE
    );
  }

  /** 按当前产品初始化子页面 */
  function initChannelPanel() {
    const channelMchNo = channelMerchant.value.channelMchNo;
    if (!channelMchNo) {
      return;
    }
    const comp = getProductConsole(resolvedProduct.value).manageComponent;
    if (!comp) {
      // 不支持的产品 → 清空激活组件, 模板走 a-empty 兜底
      activeComponent.value = undefined;
      // 空态与危险操作区一起出现, 不再加载中的首帧就闪「暂不支持」
      panelSettled.value = true;
      return;
    }
    pendingInit.value = {
      channelMchNo,
      channelMerchant: channelMerchant.value,
      mchNo: mchNo.value,
    };
    if (activeComponent.value === comp) {
      // 同组件已挂载(如保存成功后刷新) → 下一帧直接 init
      nextTick(runPendingInit);
    } else {
      // 切换组件 → 触发渲染; 异步组件挂载后由 watch(activeRef) 调 init
      // 异步分包加载期间隐藏危险操作区, 待新面板挂载后一起出现
      panelSettled.value = false;
      activeComponent.value = comp;
    }
  }

  /** 从路由同步 query 至本地状态 */
  function syncRouteState() {
    if (!routeContext.isValid.value) {
      return;
    }
    mchNo.value = routeContext.query.value.mchNo;
    channelMerchantId.value = routeContext.query.value.id;
    // product 可选(不在 keys), 缺失时由 loadChannelMerchant 回填
    product.value = normalizeRouteQueryValue(route.query.product) || '';
  }

  // 只响应本页路由: 本页被 keep-alive 缓存后切到别的页面, 不会被其他页面的 query 触发(防串页)
  watch(
    () => route.query,
    () => {
      if (route.path !== ownedPath) {
        return;
      }
      syncRouteState();
    },
    { deep: true },
  );

  watch([() => product.value, () => channelMerchant.value.channelMchNo], () => {
    if (!routeContext.isValid.value || !channelMerchant.value.channelMchNo) {
      return;
    }
    nextTick(() => initChannelPanel());
  });

  // 异步组件加载完毕挂载后, 触发其 init(flush:post 确保模板 ref 已就绪)
  watch(
    activeRef,
    () => {
      // 面板真正挂载(异步分包已下载完成)后才放开危险操作区, 两者同帧出现
      if (activeRef.value) {
        panelSettled.value = true;
      }
      runPendingInit();
    },
    { flush: 'post' },
  );

  onMounted(() => {
    syncRouteState();
    if (!routeContext.isValid.value) {
      return;
    }
    loadChannelMerchant();
  });
</script>

<template>
  <RouteQueryMissingState
    v-if="!routeValid"
    :description="
      $t(
        !routeContext.query.value.mchNo
          ? 'payment.common.route.missingMchNo'
          : 'payment.merchant.channelMerchant.missingId',
      )
    "
    :back-text="$t('payment.merchant.workbench.workbench.backToList')"
    @back="routeContext.goFallback"
  />
  <div v-else class="m-3">
    <a-card variant="borderless" class="rounded-xl shadow-sm">
      <template #title>
        <div class="flex w-full items-center justify-between gap-4">
          <!-- 国际化：按通道动态展示页头标题 -->
          <PageTitleBar back :title="pageTitle" :name="channelMerchant.channelMerchantName || ''" @back="goBack">
            <!-- 银联商务多产品共页, 用标签区分具体产品类型(如"银联商务(C扫B)") -->
            <a-tag v-if="isUmsProduct(resolvedProduct) && productTypeName" color="blue" class="!ml-1">
              {{ productTypeName }}
            </a-tag>
          </PageTitleBar>
          <!-- 环境标识: 仅支持沙箱的产品展示(与支付产品配置详情页同款样式), 读通道商户固化的 sandbox 字段 -->
          <div v-if="channelMerchant.sandboxSupport" class="flex flex-none items-center">
            <a-tooltip :title="$t('payment.merchant.channelMerchant.envStatusTip')">
              <span class="flex items-center gap-1 text-sm text-muted-foreground">
                <template v-if="channelMerchant.sandbox">
                  <IconifyIcon icon="ant-design:experiment-filled" class="text-sm text-amber-500" />
                  {{ $t('payment.constant.product.productConfig.sandboxLabel') }}
                </template>
                <template v-else>
                  <IconifyIcon icon="ant-design:setting-filled" class="text-sm text-blue-500" />
                  {{ $t('payment.constant.product.productConfig.prodLabel') }}
                </template>
              </span>
            </a-tooltip>
          </div>
        </div>
      </template>

      <a-spin :spinning="loading || !panelSettled">
        <!-- 面板未就绪时保持与空态一致的高度, 加载指示器落在正文区域中央, 布局不塌缩 -->
        <div :style="panelSettled ? undefined : { minHeight: '400px' }">
          <component v-if="activeComponent" :is="activeComponent" ref="activeRef" @success="loadChannelMerchant" />
          <div v-else-if="panelSettled" class="flex items-center justify-center" style="min-height: 400px">
            <a-empty :description="$t('payment.merchant.channelMerchant.detailNotSupportYet')" />
          </div>
        </div>

        <!-- 其他操作分组: 引用明细/同步投诉(从列表操作列移入工作台磁贴), 与下方危险操作组同款网格几何 -->
        <WorkbenchTileGrid v-if="panelSettled" class="mt-10" :groups="actionGroups" @select="handleActionSelect" />

        <!-- 危险操作分组: 复用工作台磁贴网格(页面内其它分组同款几何), 删除入口从列表操作列移入此处
             与面板共用 panelSettled 门控: 面板未就绪(接口/异步分包加载中)不渲染, 避免危险操作先出现再被顶开 -->
        <WorkbenchTileGrid
          v-if="panelSettled && hasPermission(PermCodes.Channel.Merchant.MANAGE)"
          class="mt-10"
          :groups="dangerGroups"
          @select="handleDangerSelect"
        />
      </a-spin>
    </a-card>

    <!-- 引用明细抽屉(工作台磁贴入口; 按入口复用对应端点的抽屉实现) -->
    <component
      :is="referenceDrawerComponent"
      v-model:open="referenceDrawerOpen"
      :channel-mch-no="channelMerchant.channelMchNo"
      :channel-merchant-name="channelMerchant.channelMerchantName"
    />

    <!-- 同步投诉弹窗(锁定当前通道商户, 与投诉子页「立即同步」共用) -->
    <ComplaintSyncModal v-model:open="syncModalOpen" :lock="syncLock" @synced="handleComplaintSynced" />
  </div>
</template>
