<script lang="ts" setup>
  import type { EntitySelectOption } from '@daxpay/ui-biz/components/entity-select';
  import type { TileColor, WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import type { MchStoreInfoResult, StoreOverviewResult } from '#/api/payment/merchant/store.api';

  import { computed, onMounted, ref } from 'vue';
  import { useRoute, useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { EntitySelect } from '@daxpay/ui-biz/components/entity-select';
  import { PageTitleBar } from '@daxpay/ui-biz/components/page-title-bar';
  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';
  import { useDynamicTabTitle } from '@daxpay/ui-biz/hooks/useDynamicTabTitle';

  import { VirtualDeviceApi } from '#/api/payment/device/virtual.api';
  import { MchAppInfoApi } from '#/api/payment/merchant/mch-app-info.api';
  import { MchStoreInfoApi } from '#/api/payment/merchant/store.api';
  import RouteQueryMissingState from '#/components/route/RouteQueryMissingState.vue';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';
  import { useRequiredRouteQuery } from '#/hooks/useRequiredRouteQuery';

  import MchStoreInfoEdit from '../MchStoreInfoEdit.vue';
  import StoreBindModal from './StoreBindModal.vue';
  import StoreTerminalDefaultModal from './StoreTerminalDefaultModal.vue';

  /**
   * 门店详情工作台(运营端隐藏子页, 从门店管理卡片墙「进入工作台」进入)
   *
   * 形态对齐商户工作台同款顶栏 + 分组磁贴卡片:
   * 收银与设备分组(码牌/商户终端计数来自 overview, 收款设备计数经虚拟设备分页接口 total 静默取数)
   * + 快捷绑定入口(商户名下未分配门店的收款设备/码牌/商户终端一键绑到本店)
   * + 默认设置组(默认应用/默认终端) + 门店管理组(门店信息/默认门店/删除)。
   * 开源版裁剪(对照 plus): 无云音箱/云打印与打印模板域。
   */
  defineOptions({ name: 'StoreWorkbench' });

  const route = useRoute();
  const router = useRouter();

  // 门店参数从路由 query 获取(门店主键 id + 门店号 + 商户号)
  const routeContext = useRequiredRouteQuery({
    keys: ['id', 'storeNo', 'mchNo'],
    messageKey: 'payment.common.route.missingStoreContext',
    fallbackPath: () => {
      // 保留 mchNo 时回门店列表, 否则回商户列表
      const mchNo = String(route.query.mchNo ?? '').trim();
      return mchNo ? { path: '/payment/merchant/store', query: { mchNo } } : '/payment/merchant';
    },
  });

  const { hasPermission } = usePermission();
  const { confirm, message } = useMessage();
  // 页签标题动态化为「{门店名} · 门店工作台」
  const { setTabObjectTitle } = useDynamicTabTitle($t('payment.merchant.store.workbench.title'));

  const loading = ref(false);
  const storeInfo = ref<MchStoreInfoResult>({});
  const overview = ref<StoreOverviewResult>({});
  // 收款设备(虚拟设备)绑定数(分页接口 total 静默取数, 失败不展示)
  const deviceCount = ref<number | undefined>(undefined);
  const storeEditRef = ref<InstanceType<typeof MchStoreInfoEdit>>();
  const bindModalRef = ref<InstanceType<typeof StoreBindModal>>();
  // 默认终端设置弹窗(默认设置组一级操作)
  const terminalDefaultRef = ref<InstanceType<typeof StoreTerminalDefaultModal>>();

  // 默认支付应用设置弹窗(工作台一级操作)
  const appModalOpen = ref(false);
  const appSaving = ref(false);
  const selectedAppId = ref<string | undefined>();
  const appOptions = ref<EntitySelectOption[]>([]);

  const storeId = computed(() => routeContext.query.value.id);
  const storeNo = computed(() => routeContext.query.value.storeNo);
  const mchNo = computed(() => routeContext.query.value.mchNo);
  const canManageStore = computed(() => hasPermission(PermCodes.Merchant.Store.MANAGE));

  /**
   * 功能卡片(收银与设备 + 快捷绑定 + 默认设置 + 门店管理, 数量标签来自 overview/设备分页)
   */
  const functionCards = computed((): WorkbenchTileGroup[] => {
    const o = overview.value;
    // 收银与设备(本店绑定的收款设备与码牌)
    const cashierCards: WorkbenchTile[] = [];
    if (hasPermission(PermCodes.Device.Virtual.VIEW)) {
      cashierCards.push({
        key: 'device',
        // 收款设备(虚拟设备)
        title: $t('payment.merchant.store.workbench.tileDevice'),
        icon: 'lucide:monitor-speaker',
        description: $t('payment.merchant.store.workbench.tileDeviceDesc'),
        count: deviceCount.value,
        countUnit: $t('payment.merchant.store.workbench.countUnitDevice'),
      });
    }
    if (hasPermission(PermCodes.Device.QrCode.VIEW)) {
      cashierCards.push({
        key: 'qrcode',
        title: $t('payment.merchant.store.workbench.tileQrcode'),
        icon: 'lucide:qr-code',
        description: $t('payment.merchant.store.workbench.tileQrcodeDesc'),
        count: o.qrCodeCount,
        countUnit: $t('payment.merchant.store.workbench.countUnitQrcode'),
      });
    }
    if (hasPermission(PermCodes.Merchant.Terminal.VIEW)) {
      cashierCards.push({
        key: 'terminal',
        // 商户终端
        title: $t('payment.merchant.store.workbench.tileTerminal'),
        icon: 'ant-design:monitor-outlined',
        description: $t('payment.merchant.store.workbench.tileTerminalDesc'),
        count: o.terminalCount,
        countUnit: $t('payment.merchant.store.workbench.countUnitTerminal'),
      });
    }
    // 快捷绑定卡(弹窗内选商户名下未分配门店的收款设备/码牌/商户终端绑到本店)
    const bindCards: WorkbenchTile[] = [];
    if (hasPermission(PermCodes.Device.Virtual.MANAGE)) {
      bindCards.push({
        key: 'bindDevice',
        title: $t('payment.merchant.store.workbench.tileBindDevice'),
        icon: 'ant-design:link-outlined',
        description: $t('payment.merchant.store.workbench.tileBindDeviceDesc'),
      });
    }
    if (hasPermission(PermCodes.Device.QrCode.MANAGE)) {
      bindCards.push({
        key: 'bindQrcode',
        title: $t('payment.merchant.store.workbench.tileBindQrcode'),
        icon: 'ant-design:plus-square-outlined',
        description: $t('payment.merchant.store.workbench.tileBindQrcodeDesc'),
      });
    }
    if (hasPermission(PermCodes.Merchant.Terminal.MANAGE)) {
      bindCards.push({
        key: 'bindTerminal',
        title: $t('payment.merchant.store.workbench.tileBindTerminal'),
        icon: 'lucide:link-2',
        description: $t('payment.merchant.store.workbench.tileBindTerminalDesc'),
      });
    }
    // 默认设置组(一级操作: 默认应用/默认终端, 当前值直接写在卡片描述上)
    const defaultCards: WorkbenchTile[] = [];
    if (canManageStore.value) {
      defaultCards.push({
        key: 'defaultApp',
        title: $t('payment.merchant.store.workbench.tileDefaultApp'),
        icon: 'ant-design:appstore-outlined',
        description: o.storeAppId
          ? $t('payment.merchant.store.workbench.tileDefaultAppStore', {
              name: o.storeAppName || o.storeAppId,
            })
          : o.mchDefaultAppId
            ? $t('payment.merchant.store.workbench.tileDefaultAppFollow', {
                name: o.mchDefaultAppName || o.mchDefaultAppId,
              })
            : $t('payment.merchant.store.workbench.tileDefaultAppNone'),
      });
    }
    if (hasPermission(PermCodes.Merchant.Terminal.MANAGE)) {
      defaultCards.push({
        key: 'defaultTerminal',
        title: $t('payment.merchant.store.workbench.tileDefaultTerminal'),
        icon: 'ant-design:desktop-outlined',
        // 当前默认终端名(号), 停用态追加后缀, 未设置给引导文案
        description: o.defaultTerminalNo
          ? $t('payment.merchant.store.workbench.tileDefaultTerminalSet', {
              name: o.defaultTerminalName || o.defaultTerminalNo,
              no: o.defaultTerminalNo,
            }) +
            (o.defaultTerminalEnable === false
              ? $t('payment.merchant.store.workbench.tileDefaultTerminalDisabledSuffix')
              : '')
          : $t('payment.merchant.store.workbench.tileDefaultTerminalNone'),
      });
    }
    // 门店编辑入口卡片化(顶栏不放「编辑」按钮, 对齐商户工作台管理操作先例)
    const manageCards: WorkbenchTile[] = hasPermission(PermCodes.Merchant.Store.MANAGE)
      ? [
          {
            key: 'storeInfo',
            title: $t('payment.merchant.store.workbench.tileStoreInfo'),
            icon: 'ant-design:shop-outlined',
            description: $t('payment.merchant.store.workbench.tileStoreInfoDesc'),
          },
          {
            key: 'defaultStore',
            title: $t('payment.merchant.store.store.defaultStore'),
            // 已默认用实心星 + 主色强调(当前生效态), 未默认保持普通色与空心星; 红色只留给删除
            icon: storeInfo.value.defaultStore ? 'ant-design:star-filled' : 'ant-design:star-outlined',
            description: storeInfo.value.defaultStore
              ? $t('payment.merchant.store.workbench.tileDefaultStoreActiveDesc')
              : $t('payment.merchant.store.workbench.tileDefaultStoreDesc'),
            active: !!storeInfo.value.defaultStore,
          },
          {
            key: 'deleteStore',
            title: $t('payment.merchant.store.workbench.tileDeleteStore'),
            icon: 'ant-design:delete-outlined',
            description: $t('payment.merchant.store.workbench.tileDeleteStoreDesc'),
            danger: true,
          },
        ]
      : [];
    return [
      ...(cashierCards.length > 0
        ? [
            {
              group: $t('payment.merchant.store.workbench.groupCashier'),
              color: 'orange' as TileColor,
              cards: cashierCards,
            },
          ]
        : []),
      ...(bindCards.length > 0
        ? [{ group: $t('payment.merchant.store.workbench.groupBind'), color: 'purple' as TileColor, cards: bindCards }]
        : []),
      ...(defaultCards.length > 0
        ? [
            {
              group: $t('payment.merchant.store.workbench.groupDefault'),
              color: 'blue' as TileColor,
              cards: defaultCards,
            },
          ]
        : []),
      ...(manageCards.length > 0
        ? [
            {
              group: $t('payment.merchant.store.workbench.groupManage'),
              color: 'gray' as TileColor,
              cards: manageCards,
            },
          ]
        : []),
    ];
  });

  /** 全部磁贴(网格只回传 key, 这里按 key 反查磁贴配置) */
  const allTiles = computed(() => functionCards.value.flatMap((g) => g.cards));

  /**
   * 加载门店详情(标题与页签用)
   */
  async function loadStoreInfo() {
    const { data } = await MchStoreInfoApi.get(storeId.value);
    if (data) {
      storeInfo.value = data;
      // 页签标题动态化为「{门店名} · 门店工作台」
      setTabObjectTitle(data.storeName || '');
    }
  }

  /**
   * 加载门店概况聚合(码牌/商户终端计数徽标)
   */
  async function loadOverview() {
    const { data } = await MchStoreInfoApi.overview(storeId.value);
    overview.value = data || {};
  }

  /**
   * 加载本店收款设备绑定数(虚拟设备分页接口 total 静默取数, 失败不展示徽标)
   */
  async function loadDeviceCount() {
    try {
      const { data } = await VirtualDeviceApi.page({
        current: 1,
        size: 1,
        mchNo: mchNo.value,
        storeNo: storeNo.value,
      });
      deviceCount.value = Number(data?.total) || 0;
    } catch {
      deviceCount.value = undefined;
    }
  }

  /**
   * 编辑/绑定后全量刷新(详情 + 概况 + 设备计数)
   */
  function handleRefresh() {
    loadStoreInfo();
    loadOverview();
    loadDeviceCount();
  }

  /**
   * 打开「设置默认支付应用」弹窗(该商户启用应用)并回显本店当前应用
   */
  async function openAppModal() {
    selectedAppId.value = overview.value.storeAppId ?? undefined;
    appModalOpen.value = true;
    const { data } = await MchAppInfoApi.enableList(mchNo.value, true);
    // label 保留「应用名 (应用号)」完整串供本地搜索; name/no 供下拉项与选中态双列展示
    appOptions.value = (data || [])
      .filter((item) => !!item.appId)
      .map((item) => ({
        label: item.appName || item.appId!,
        value: item.appId!,
        name: item.appName || item.appId!,
        no: item.appId!,
        // 默认应用灰签(复用商户应用模块既有词条, 不新增文案)
        tag: item.defaultApp ? $t('payment.merchant.app.app.defaultApp') : undefined,
      }));
  }

  /**
   * 弹窗内保存默认应用
   *
   * 清空(选「跟随商户默认」)且商户本身没有默认应用时二次确认, 避免按门店收款的入口失去可用应用。
   */
  async function handleSaveApp() {
    if (!selectedAppId.value && overview.value.storeAppId && !overview.value.mchDefaultAppId) {
      const ok = await new Promise<boolean>((resolve) => {
        confirm({
          content: $t('payment.merchant.store.workbench.confirmClearAppNoMchDefault'),
          okButtonProps: { danger: true },
          onOk: () => resolve(true),
          onCancel: () => resolve(false),
        });
      });
      if (!ok) {
        return;
      }
    }
    appSaving.value = true;
    try {
      // 空串 = 清空, 跟随商户默认应用
      await MchStoreInfoApi.setApp(storeId.value, selectedAppId.value ?? '');
      message.success($t('common.operationSuccess'));
      appModalOpen.value = false;
      loadOverview();
    } finally {
      appSaving.value = false;
    }
  }

  /**
   * 设为默认门店(同商户唯一, 后端先清后设)
   */
  function handleSetDefaultStore() {
    confirm({
      content: $t('payment.merchant.store.store.confirmSetDefault'),
      onOk() {
        return MchStoreInfoApi.setDefault(storeId.value).then(() => {
          message.success($t('payment.merchant.store.workbench.setDefaultOk'));
          loadStoreInfo();
        });
      },
    });
  }

  /**
   * 取消默认门店(未指定门店的收单将无法回落, 需二次确认)
   */
  function handleClearDefaultStore() {
    confirm({
      content: $t('payment.merchant.store.workbench.confirmClearDefaultStore'),
      okButtonProps: { danger: true },
      onOk() {
        return MchStoreInfoApi.clearDefault(storeId.value).then(() => {
          message.success($t('payment.merchant.store.workbench.clearDefaultOk'));
          loadStoreInfo();
        });
      },
    });
  }

  onMounted(() => {
    if (!routeContext.isValid.value) {
      return;
    }
    loading.value = true;
    Promise.all([loadStoreInfo(), loadOverview()])
      .then(() => loadDeviceCount())
      .finally(() => {
        loading.value = false;
      });
  });

  /**
   * 返回门店列表(带 mchNo 回跳)
   */
  function handleBack() {
    router.push({
      path: '/payment/merchant/store',
      query: { mchNo: mchNo.value },
    });
  }

  /**
   * 卡片点击分发: 对象卡跳对应列表页并预置商户+门店筛选, 快捷绑定卡开弹窗,
   * 默认应用/默认终端卡开设置弹窗, 门店信息卡开编辑抽屉, 删除卡经二次确认后删除门店
   */
  function handleCardSelect(key: string) {
    const card = allTiles.value.find((c) => c.key === key);
    if (!card) {
      return;
    }
    const routeMap: Record<string, string> = {
      device: '/device/virtual',
      qrcode: '/device/qrcode',
      terminal: '/payment/device/terminal/system',
    };
    const target = routeMap[card.key];
    if (target) {
      // 基础筛选参数(预置商户+门店过滤)
      const query: Record<string, string> = { mchNo: mchNo.value, storeNo: storeNo.value };
      // 终端列表页带回退按钮, 额外带 from=store + 门店 id 供原路返回门店工作台; 设备/码牌页无回退不携带
      if (card.key === 'terminal') {
        query.id = storeId.value;
        query.from = 'store';
      }
      router.push({ path: target, query });
      return;
    }
    switch (card.key) {
      case 'bindDevice':
      case 'bindQrcode':
      case 'bindTerminal': {
        // 快捷绑定弹窗(收款设备/码牌/商户终端)
        const bindMode = card.key === 'bindQrcode' ? 'qrcode' : card.key === 'bindTerminal' ? 'terminal' : 'device';
        bindModalRef.value?.show(bindMode, {
          mchNo: mchNo.value!,
          storeNo: storeNo.value!,
          storeName: storeInfo.value.storeName,
        });
        break;
      }
      case 'defaultApp': {
        openAppModal();
        break;
      }
      case 'defaultStore': {
        if (storeInfo.value.defaultStore) {
          handleClearDefaultStore();
        } else {
          handleSetDefaultStore();
        }
        break;
      }
      case 'defaultTerminal': {
        // 设置默认终端弹窗
        terminalDefaultRef.value?.show({
          mchNo: mchNo.value!,
          storeNo: storeNo.value!,
          storeName: storeInfo.value.storeName,
        });
        break;
      }
      case 'deleteStore': {
        handleDeleteStore();
        break;
      }
      case 'storeInfo': {
        // 打开编辑抽屉(复用门店卡片墙同款 MchStoreInfoEdit)
        storeEditRef.value?.showEdit(mchNo.value!, storeInfo.value);
        break;
      }
      // No default
    }
  }

  /**
   * 删除当前门店
   *
   * 默认门店禁止删除(与 MchStoreInfoService.delete 后端校验对齐),
   * 需先把其他门店设为默认, 再删除当前门店; 删除成功后回门店列表。
   */
  function handleDeleteStore() {
    if (storeInfo.value.defaultStore) {
      message.warning($t('payment.merchant.store.store.deleteDefaultBlocked'));
      return;
    }
    confirm({
      content: $t('payment.merchant.store.store.confirmDelete'),
      okButtonProps: { danger: true },
      onOk() {
        return MchStoreInfoApi.delete(storeId.value).then(() => {
          message.success($t('common.operationSuccess'));
          router.push({ path: '/payment/merchant/store', query: { mchNo: mchNo.value } });
        });
      },
    });
  }
</script>

<template>
  <RouteQueryMissingState
    v-if="!routeContext.isValid"
    :description="$t('payment.common.route.missingStoreContext')"
    :back-text="$t('payment.merchant.store.workbench.backToList')"
    @back="routeContext.goFallback"
  />
  <div v-else class="m-3">
    <a-spin :spinning="loading">
      <a-card variant="borderless" class="rounded-xl shadow-sm">
        <template #title>
          <!-- 标题栏: 返回 + 功能名 +（门店名） + 默认标签, 与工作台子页统一形态 -->
          <PageTitleBar
            back
            :title="$t('payment.merchant.store.workbench.title')"
            :name="storeInfo.storeName || ''"
            @back="handleBack"
          >
            <!-- 默认门店标签 -->
            <a-tag v-if="storeInfo.defaultStore" color="processing" class="!m-0 !text-xs">
              {{ $t('payment.merchant.store.store.defaultStore') }}
            </a-tag>
          </PageTitleBar>
        </template>

        <!-- 功能分组磁贴: 统一走工作台磁贴网格(组标题/卡片几何与其它工作台一致) -->
        <WorkbenchTileGrid :groups="functionCards" @select="handleCardSelect" />
      </a-card>
    </a-spin>

    <!-- 设置默认支付应用 -->
    <a-modal
      v-model:open="appModalOpen"
      :title="$t('payment.merchant.store.workbench.setAppTitle')"
      :confirm-loading="appSaving"
      @ok="handleSaveApp"
    >
      <EntitySelect
        v-model:value="selectedAppId"
        :options="appOptions"
        style="width: 100%"
        :placeholder="$t('payment.merchant.store.store.defaultAppPlaceholder')"
      />
      <div class="mt-2 text-xs text-muted-foreground">
        {{ $t('payment.merchant.store.store.defaultAppTip') }}
      </div>
    </a-modal>

    <MchStoreInfoEdit ref="storeEditRef" @ok="handleRefresh" />
    <StoreBindModal ref="bindModalRef" @ok="handleRefresh" />
    <StoreTerminalDefaultModal ref="terminalDefaultRef" @ok="handleRefresh" />
  </div>
</template>
