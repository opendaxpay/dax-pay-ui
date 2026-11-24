<script lang="ts" setup>
  import type { DeviceTestParam } from '@daxpay/ui-biz/components/device-test';
  import type { MenuProps } from 'antdv-next';
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import type { VirtualDeviceResult } from '#/api/payment/device/virtual.api';

  import { computed, onMounted, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { DeviceTestDialog } from '@daxpay/ui-biz/components/device-test';
  import { NameNoCell } from '@daxpay/ui-biz/components/name-no-cell';
  import { useActionColumnWidth } from '@daxpay/ui-biz/hooks/useActionColumnWidth';
  import { useDynamicTabTitle } from '@daxpay/ui-biz/hooks/useDynamicTabTitle';
  import { confirmExport } from '@daxpay/ui-biz/utils/export-download';

  import { VirtualDeviceApi } from '#/api/payment/device/virtual.api';
  import { MerchantApi, merchantOptionLoader } from '#/api/payment/merchant/merchant.api';
  import { BQuery, type QueryField } from '#/components/query';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';
  import { normalizeRouteQueryValue } from '#/hooks/useRequiredRouteQuery';

  import ActivationQrModal from './components/ActivationQrModal.vue';
  import DeviceBindMerchantModal from './DeviceBindMerchantModal.vue';
  import DeviceVirtualGenerateDrawer from './DeviceVirtualGenerateDrawer.vue';
  import VirtualDeviceEditDrawer from './VirtualDeviceEditDrawer.vue';

  /**
   * 虚拟设备管理(简版, 手机 APP 变云音箱/云打印)
   *
   * 生命周期入口: 生成(原子产号+入库) + 归属维护(绑定/解绑商户) + 编辑(名称/启停)
   * + 激活二维码(扫码完成设备绑定, 服务器地址 APP 编译期内置) + 试播/试打端到端验证;
   * 裁剪: 无代理商分拨/收回、无 CSV 导出、无监控、无激活日志、无只读详情抽屉。
   * 删除守卫: 未激活且未绑定才可删(后端校验)。
   */
  defineOptions({ name: 'VirtualDeviceList' });

  const route = useRoute();
  const router = useRouter();
  // 从商户/门店工作台带参跳入时, 页签标题动态化为「{商户名} · 菜单名」; 直连进入不设置, 保持菜单标题
  const { setTabObjectTitle, resetTabTitle } = useDynamicTabTitle($t('menu.device.virtual'));
  // URL 预置的商户号(仅用于页签标题动态化, 手动改筛选不改标题)
  const presetMchNo = ref('');
  // 当前筛选商户名(跟随商户筛选变化查询, 页头提示与动态页签共用)
  const currentMchName = ref('');
  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  const actionColumnWidth = useActionColumnWidth(160);

  const loading = ref(false);
  // 导出中标记(服务端为内存生成, 期间禁用按钮防重复提交)
  const exporting = ref(false);
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();
  const generateRef = ref<InstanceType<typeof DeviceVirtualGenerateDrawer>>();
  const editRef = ref<InstanceType<typeof VirtualDeviceEditDrawer>>();
  const activationQrRef = ref<InstanceType<typeof ActivationQrModal>>();
  const bindMerchantRef = ref<InstanceType<typeof DeviceBindMerchantModal>>();

  // 勾选行(仅当前页, 查询/翻页后清空)
  const selectedRows = ref<VirtualDeviceResult[]>([]);

  // 试播/试打弹窗状态(金额/渠道/输出模式参数化)
  const testOpen = ref(false);
  const testMode = ref<'announce' | 'print'>('announce');
  const testDevice = ref<VirtualDeviceResult>();

  const queryForm = ref<Record<string, any>>({});

  // 当前筛选商户名: 跟随商户筛选查询(供页头提示与预置页签标题展示); 手动改筛选不改页签标题
  watch(
    () => queryForm.value.mchNo,
    (mchNo) => {
      currentMchName.value = '';
      if (!mchNo) {
        return;
      }
      const target = String(mchNo);
      MerchantApi.findByMchNo(target).then(({ data }) => {
        // 查询期间筛选已切换到其他商户时不回填(防异步竞态串显)
        if (String(queryForm.value.mchNo) === target) {
          currentMchName.value = data?.mchName || '';
          // 仅 URL 预置的商户上下文动态化页签标题
          if (target === presetMchNo.value) {
            setTabObjectTitle(currentMchName.value);
          }
        }
      });
    },
    { immediate: true },
  );

  const queryFields = computed<QueryField[]>(() => [
    {
      type: 'string',
      field: 'deviceNo',
      // 设备号
      name: $t('payment.device.virtual.field.deviceNo'),
      placeholder: $t('common.pleaseInput'),
    },
    {
      type: 'string',
      field: 'batchNo',
      // 批次号
      name: $t('payment.device.virtual.field.batchNo'),
      placeholder: $t('common.pleaseInput'),
    },
    {
      type: 'merchant',
      field: 'mchNo',
      // 商户
      name: $t('payment.device.virtual.field.merchant'),
    },
    {
      type: 'string',
      field: 'storeNo',
      // 门店号
      name: $t('payment.device.virtual.field.storeNo'),
      placeholder: $t('common.pleaseInput'),
    },
    {
      type: 'list',
      field: 'enable',
      // 状态
      name: $t('payment.device.virtual.field.enable'),
      placeholder: $t('common.pleaseSelect'),
      selectList: [
        { label: $t('payment.device.virtual.enabled'), value: 'true' },
        { label: $t('payment.device.virtual.disabled'), value: 'false' },
      ],
    },
  ]);

  const pageConfig = ref({
    currentPage: 1,
    pageSize: 10,
    total: 0,
  });

  const tableData = ref<VirtualDeviceResult[]>([]);

  /**
   * 同步勾选行
   */
  function handleCheckboxChange() {
    selectedRows.value = (xTable.value?.getCheckboxRecords() || []) as VirtualDeviceResult[];
  }

  /**
   * 分页查询虚拟设备
   */
  function queryPage() {
    loading.value = true;
    VirtualDeviceApi.page({
      current: pageConfig.value.currentPage,
      size: pageConfig.value.pageSize,
      ...queryForm.value,
    })
      .then((res: any) => {
        tableData.value = res.data.records || [];
        pageConfig.value.total = Number(res.data.total) || 0;
        // 同步清空表格勾选与业务选中态, 避免按钮/复选框状态不一致
        xTable.value?.clearCheckboxRow();
        selectedRows.value = [];
        loading.value = false;
      })
      .catch(() => {
        loading.value = false;
      });
  }

  function resetQuery() {
    queryForm.value = {};
    pageConfig.value.currentPage = 1;
    queryPage();
  }

  function handlePageChange({ currentPage, pageSize }: any) {
    pageConfig.value.currentPage = currentPage;
    pageConfig.value.pageSize = pageSize;
    queryPage();
  }

  onMounted(() => {
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    // 商户工作台/门店工作台跳转入口带 mchNo/storeNo 时预置筛选(直达菜单访问则不带, 展示全量)
    const urlMchNo = normalizeRouteQueryValue(route.query.mchNo);
    if (urlMchNo) {
      // 记录预置商户号: 页签标题仅在 URL 预置的商户上下文下动态化(手动改筛选不改标题)
      presetMchNo.value = urlMchNo;
      queryForm.value.mchNo = urlMchNo;
    }
    const presetStoreNo = normalizeRouteQueryValue(route.query.storeNo);
    if (presetStoreNo) {
      queryForm.value.storeNo = presetStoreNo;
    }
    queryPage();
  });

  /**
   * 打开生成抽屉(原子产号+入库)
   *
   * 带商户/门店筛选时把上下文带入抽屉: 默认生成即绑定当前商户, 也可切换为入平台库存
   */
  function handleGenerate() {
    generateRef.value?.show({
      mchNo: queryForm.value.mchNo ? String(queryForm.value.mchNo) : undefined,
      storeNo: queryForm.value.storeNo ? String(queryForm.value.storeNo) : undefined,
    });
  }

  /**
   * 清除 URL 上指定的筛选参数(防刷新后重新预置筛选挡住新设备)
   */
  function clearUrlQuery(keys: string[]) {
    const rest = { ...route.query };
    keys.forEach((key) => delete rest[key]);
    router.replace({ query: rest });
  }

  /**
   * 清除 URL 上的商户上下文参数(防刷新后重新预置商户/门店筛选挡住平台库存设备)
   */
  function clearMerchantQueryFromUrl() {
    // 上下文已失效: 之后手动选商户不再动态化页签标题
    presetMchNo.value = '';
    clearUrlQuery(['appId', 'mchNo', 'storeNo']);
  }

  /**
   * 生成完成: 按本批批次号筛选并刷新
   *
   * 绑定当前商户生成: 商户筛选保持当前上下文并把应用/门店筛选同步为本次生成值, 新设备直接可见;
   * 入平台库存生成: 当前带商户/门店/应用筛选时新设备必被挡住,
   * 清除筛选(含 URL 参数)后按批次号展示, 并把页签标题恢复为菜单标题。
   */
  function handleGenerateOk(payload: { appId?: string; batchNo: string; mchNo?: string; storeNo?: string }) {
    pageConfig.value.currentPage = 1;
    queryForm.value.batchNo = payload.batchNo;
    if (payload.mchNo) {
      syncGenerateOwnerQuery(payload);
      queryPage();
      return;
    }
    if (queryForm.value.mchNo || queryForm.value.storeNo || queryForm.value.appId) {
      delete queryForm.value.mchNo;
      delete queryForm.value.storeNo;
      delete queryForm.value.appId;
      resetTabTitle();
      clearMerchantQueryFromUrl();
      message.info($t('payment.device.virtual.stockCreatedInfo'));
    }
    queryPage();
  }

  /**
   * 生成即绑定后的筛选与 URL 同步
   *
   * 商户/应用/门店筛选对齐为本次生成值(空值=全部应用/商户通用, 从筛选与 URL 移除),
   * 保证刷新后新设备仍在当前视图可见
   */
  function syncGenerateOwnerQuery(payload: { appId?: string; mchNo?: string; storeNo?: string }) {
    const urlQuery: Record<string, any> = { ...route.query };
    const bindFields: Array<'appId' | 'mchNo' | 'storeNo'> = ['appId', 'mchNo', 'storeNo'];
    bindFields.forEach((field) => {
      const value = payload[field];
      if (value) {
        queryForm.value[field] = value;
        urlQuery[field] = value;
      } else {
        delete queryForm.value[field];
        delete urlQuery[field];
      }
    });
    router.replace({ query: urlQuery });
  }

  /**
   * 查看全部设备: 清除全部筛选与商户上下文, 回到全局虚拟设备台账
   */
  function handleShowAllDevices() {
    resetQuery();
    resetTabTitle();
    clearMerchantQueryFromUrl();
  }

  /**
   * 导出虚拟设备清单(时间列由后端按当前用户时区格式化)
   *
   * 勾选优先: 有勾选行只导勾选行(忽略其余筛选条件), 无勾选按当前查询条件全量导出。
   */
  async function handleExport() {
    const checkedIds = selectedRows.value
      .map((row) => row.id)
      .filter(Boolean)
      .join(',');
    // 重操作, 先二次确认并复核导出范围的数据量(勾选导出按勾选条数, 未勾选按当前条件总数)
    const confirmed = checkedIds
      ? await confirmExport(checkedIds.split(',').length, $t('payment.common.export.scopeSelected'))
      : await confirmExport(pageConfig.value.total);
    if (!confirmed) {
      return;
    }
    exporting.value = true;
    // 失败提示已由 downloadExportFile 统一弹出, 此处只复位按钮状态
    await VirtualDeviceApi.exportExcel(queryForm.value, checkedIds || undefined, {
      fileName: `${$t('payment.device.virtual.exportFileName')}.xlsx`,
      failedText: $t('payment.device.virtual.exportFailed'),
    }).finally(() => {
      exporting.value = false;
    });
  }

  /**
   * 获取勾选 id, 无勾选时给出提示
   */
  function getSelectedIds(): null | string[] {
    const ids = selectedRows.value.map((row) => row.id!).filter(Boolean);
    if (ids.length === 0) {
      message.warning($t('payment.device.virtual.selectRequired'));
      return null;
    }
    return ids;
  }

  /**
   * 批量绑定商户(商户+应用+门店三件套, 弹窗已支持 ids 数组)
   */
  function handleBatchBindMerchant() {
    handleBindMerchant();
  }

  /**
   * 批量解绑商户(凭证重置, 设备端需重新激活; 危险操作二次确认)
   */
  function handleBatchUnbindMerchant() {
    const ids = getSelectedIds();
    if (!ids) {
      return;
    }
    confirm({
      content: $t('payment.device.virtual.confirmBatchUnbind', { count: ids.length }),
      onOk() {
        return VirtualDeviceApi.unbindMerchant(ids).then(() => {
          message.success($t('payment.device.virtual.batchUnbindSuccess', { count: ids.length }));
          queryPage();
        });
      },
    });
  }

  /**
   * 工具栏批量操作菜单(绑定/解绑商户)
   *
   * a-dropdown 的 menu prop 要求 MenuProps 对象(items+onClick), 传裸数组会因 menu.items
   * 为空导致弹出层渲染为空(点击无反应)——全站统一走 items+onClick 形态
   */
  function getBatchActionMenu(): MenuProps {
    return {
      items: [
        { key: 'batchBindMerchant', label: $t('payment.device.virtual.batchBindMerchant') },
        { key: 'batchUnbindMerchant', label: $t('payment.device.virtual.batchUnbindMerchant'), danger: true },
      ],
      onClick: ({ key }: { key: string }) => {
        if (key === 'batchBindMerchant') {
          handleBatchBindMerchant();
        } else if (key === 'batchUnbindMerchant') {
          handleBatchUnbindMerchant();
        }
      },
    };
  }

  /**
   * 绑定商户 / 调整应用门店
   *
   * 单台已绑定走「调整应用/门店」: 回填当前归属并锁定商户(跨商户改绑后端拒绝, 须先解绑);
   * 批量含已绑定设备一律拦下: 整批应用/门店不一致时留空提交会清空对应配置,
   * 且后端逐台校验会整批失败——调整请单台操作, 换商户请先「解绑商户」。
   */
  function handleBindMerchant(rows?: VirtualDeviceResult[]) {
    const list = rows ?? selectedRows.value;
    if (list.length === 0) {
      message.warning($t('payment.device.virtual.selectRequired'));
      return;
    }
    const boundRows = list.filter((row) => !!row.mchNo);
    // 单台已绑定: 调整模式
    if (list.length === 1 && boundRows.length === 1) {
      const row = list[0]!;
      bindMerchantRef.value?.show([row.id!], {
        appId: row.appId,
        mchNo: row.mchNo,
        storeNo: row.storeNo,
      });
      return;
    }
    // 批量含已绑定设备: 拦下
    if (boundRows.length > 0) {
      message.warning(
        $t('payment.device.virtual.bind.batchBoundIntercept', {
          bound: boundRows.length,
          total: list.length,
        }),
      );
      return;
    }
    // 全部未绑定: 全新绑定
    bindMerchantRef.value?.show(list.map((row) => row.id!));
  }

  /**
   * 解绑商户(凭证重置, 设备端需重新激活)
   */
  function handleUnbindMerchant(row: VirtualDeviceResult) {
    confirm({
      content: $t('payment.device.virtual.confirmUnbind'),
      onOk() {
        return VirtualDeviceApi.unbindMerchant([row.id!]).then(() => {
          message.success($t('payment.device.virtual.unbindSuccess'));
          queryPage();
        });
      },
    });
  }

  /**
   * 启停切换(列表开关直切)
   */
  function handleEnable(row: VirtualDeviceResult, enable: boolean) {
    VirtualDeviceApi.changeEnable(row.id!, enable).then(() => {
      message.success(
        enable ? $t('payment.device.virtual.enableSuccess') : $t('payment.device.virtual.disableSuccess'),
      );
      row.enable = enable;
    });
  }

  /**
   * 打开编辑抽屉(名称/启停)
   */
  function handleEdit(row: VirtualDeviceResult) {
    editRef.value?.show(row);
  }

  /**
   * 删除(未激活且未绑定才可删, 后端守卫; 危险操作二次确认)
   */
  function handleDelete(row: VirtualDeviceResult) {
    confirm({
      content: $t('payment.device.virtual.confirmDelete'),
      onOk() {
        return VirtualDeviceApi.delete(row.id!).then(() => {
          message.success($t('common.operationSuccess'));
          queryPage();
        });
      },
    });
  }

  /**
   * 打开激活二维码弹窗(扫码即完成设备绑定)
   */
  function handleShowQr(row: VirtualDeviceResult) {
    activationQrRef.value?.show(row);
  }

  /**
   * 试播(可调金额与收款方式, 弹窗内看预计播报文案)
   */
  function handleTest(row: VirtualDeviceResult) {
    testDevice.value = row;
    testMode.value = 'announce';
    testOpen.value = true;
  }

  /**
   * 试打(可选金额/收款方式/输出模式/单号/版式)
   */
  function handleTestPrint(row: VirtualDeviceResult) {
    testDevice.value = row;
    testMode.value = 'print';
    testOpen.value = true;
  }

  /**
   * 试播预计文案取数(仅弹窗内展示「预计播报」, 不下发设备; 随参数防抖刷新)
   */
  function fetchTestSpeech(amountFen: number, channel: string): Promise<string> {
    return VirtualDeviceApi.testSpeech({ amountFen, channel }).then((res) => res.data ?? '');
  }

  /**
   * 试播/试打弹窗下发: 按模式适配端点
   * (试播走 test 真下发 audio.test, 试打走 test-print 真下发)
   */
  function submitTest(param: DeviceTestParam): Promise<string> {
    const request = testMode.value === 'announce' ? VirtualDeviceApi.test(param) : VirtualDeviceApi.testPrint(param);
    return request.then((res) => res.data ?? '');
  }

  /**
   * 行内更多菜单(调试/出码/归属/删除; 危险操作置底)
   *
   * a-dropdown 的 menu prop 要求 MenuProps 对象(items+onClick), 传裸数组会因 menu.items
   * 为空导致弹出层渲染为空(点击无反应)——全站统一走 items+onClick 形态
   */
  function getActionMenu(row: VirtualDeviceResult): MenuProps {
    const items: any[] = [
      // 未激活设备无法接收指令
      { key: 'test', label: $t('payment.device.virtual.actionTest'), disabled: !row.activated },
      { key: 'testPrint', label: $t('payment.device.virtual.actionTestPrint'), disabled: !row.activated },
      { key: 'qr', label: $t('payment.device.virtual.actionQr') },
      { type: 'divider' as const, key: 'd1' },
    ];
    if (row.mchNo) {
      // 已绑定: 调整应用/门店(商户锁定), 换商户须先解绑
      items.push(
        { key: 'bind', label: $t('payment.device.virtual.actionAdjust') },
        { key: 'unbind', label: $t('payment.device.virtual.actionUnbind'), danger: true },
      );
    } else {
      items.push({ key: 'bind', label: $t('payment.device.virtual.actionBind') });
    }
    items.push({ type: 'divider' as const, key: 'd2' }, { key: 'delete', label: $t('common.delete'), danger: true });
    return {
      items,
      onClick: ({ key }: any) => handleActionMenu({ key }, row),
    };
  }

  /**
   * 行内更多菜单点击分发
   */
  function handleActionMenu(info: { key: number | string }, row: VirtualDeviceResult) {
    switch (info.key) {
      case 'bind': {
        handleBindMerchant([row]);
        break;
      }
      case 'delete': {
        handleDelete(row);
        break;
      }
      case 'qr': {
        handleShowQr(row);
        break;
      }
      case 'test': {
        handleTest(row);
        break;
      }
      case 'testPrint': {
        handleTestPrint(row);
        break;
      }
      case 'unbind': {
        handleUnbindMerchant(row);
        break;
      }
    }
  }
</script>

<template>
  <div class="list-page-compact m-3 rounded-lg bg-background p-3">
    <!-- 商户上下文提示: 查询区商户字段默认折叠, 显式告知当前筛选口径(可一键回到全局台账) -->
    <div v-if="queryForm.mchNo" class="mb-4">
      <a-alert type="info" show-icon>
        <template #message>
          {{ $t('payment.device.virtual.contextNotice', { mchName: currentMchName || queryForm.mchNo }) }}
          <a @click="handleShowAllDevices">{{ $t('payment.device.virtual.viewAllDevices') }}</a>
        </template>
      </a-alert>
    </div>
    <a-card>
      <BQuery
        :fields="queryFields"
        :merchant-loader="merchantOptionLoader"
        :query-params="queryForm"
        @query="queryPage"
        @reset="resetQuery"
      />
    </a-card>

    <div class="mt-4">
      <a-card>
        <vxe-toolbar ref="xToolbar" custom refresh :refresh-options="{ queryMethod: queryPage }">
          <template #buttons>
            <a-space>
              <a-button v-if="hasPermission(PermCodes.Device.Virtual.MANAGE)" type="primary" @click="handleGenerate">
                {{ $t('payment.device.virtual.generate.title') }}
              </a-button>
              <!-- 批量操作: 绑定/解绑商户(无权限或无勾选时禁用) -->
              <a-dropdown
                :disabled="!hasPermission(PermCodes.Device.Virtual.MANAGE) || selectedRows.length === 0"
                :menu="getBatchActionMenu()"
              >
                <a-button :disabled="!hasPermission(PermCodes.Device.Virtual.MANAGE) || selectedRows.length === 0">
                  {{ $t('payment.device.virtual.batchActions') }}
                  <IconifyIcon icon="ant-design:down-outlined" class="inline" />
                </a-button>
              </a-dropdown>
              <a-button
                v-if="hasPermission(PermCodes.Device.Virtual.EXPORT)"
                :loading="exporting"
                @click="handleExport"
              >
                {{ $t('payment.device.virtual.export') }}
              </a-button>
            </a-space>
          </template>
        </vxe-toolbar>
        <vxe-table
          ref="xTable"
          :row-config="{ keyField: 'id' }"
          :data="tableData"
          :loading="loading"
          @checkbox-change="handleCheckboxChange"
          @checkbox-all="handleCheckboxChange"
        >
          <vxe-column type="checkbox" width="50" />
          <!-- 设备号(平台自造 SN) -->
          <vxe-column field="deviceNo" :title="$t('payment.device.virtual.field.deviceNo')" :min-width="180">
            <template #default="{ row }">
              <span class="font-mono">{{ row.deviceNo || '-' }}</span>
            </template>
          </vxe-column>
          <vxe-column field="name" :title="$t('payment.device.virtual.field.name')" :min-width="140">
            <template #default="{ row }">
              <span v-if="row.name">{{ row.name }}</span>
              <span v-else style="color: var(--text-color-placeholder)">-</span>
            </template>
          </vxe-column>
          <vxe-column field="batchNo" :title="$t('payment.device.virtual.field.batchNo')" :min-width="140">
            <template #default="{ row }">
              <span v-if="row.batchNo">{{ row.batchNo }}</span>
              <span v-else style="color: var(--text-color-placeholder)">-</span>
            </template>
          </vxe-column>
          <!-- 归属: 已绑商户显商户名 > 平台库存 -->
          <vxe-column :title="$t('payment.device.virtual.owner')" :min-width="160">
            <template #default="{ row }">
              <NameNoCell v-if="row.mchNo" :name="row.mchName" :no="row.mchNo" />
              <a-tag v-else color="default">{{ $t('payment.device.virtual.platformStock') }}</a-tag>
            </template>
          </vxe-column>
          <vxe-column
            field="activated"
            :title="$t('payment.device.virtual.activateStatus')"
            :min-width="90"
            align="center"
          >
            <template #default="{ row }">
              <a-tag v-if="row.activated" color="green">{{ $t('payment.device.virtual.activated') }}</a-tag>
              <a-tag v-else color="default">{{ $t('payment.device.virtual.notActivated') }}</a-tag>
            </template>
          </vxe-column>
          <!-- 运行状态: 未激活无从判在线, 其次在线/离线 -->
          <vxe-column field="online" :title="$t('payment.device.virtual.runStatus')" :min-width="90" align="center">
            <template #default="{ row }">
              <span v-if="!row.activated" style="color: var(--text-color-placeholder)">-</span>
              <a-tag v-else-if="row.online" color="green">{{ $t('payment.device.virtual.online') }}</a-tag>
              <a-tag v-else color="red">{{ $t('payment.device.virtual.offline') }}</a-tag>
            </template>
          </vxe-column>
          <vxe-column
            v-if="hasPermission(PermCodes.Device.Virtual.MANAGE)"
            field="enable"
            :title="$t('payment.device.virtual.enableTitle')"
            :min-width="70"
            align="center"
          >
            <template #default="{ row }">
              <a-switch :checked="row.enable" size="small" @change="(v: any) => handleEnable(row, !!v)" />
            </template>
          </vxe-column>
          <!-- 最后在线时间(心跳节流落库, 非实时值) -->
          <vxe-column
            field="lastOnlineTime"
            :title="$t('payment.device.virtual.lastOnline')"
            :min-width="180"
            formatter="formatDateTime"
          />
          <vxe-column fixed="right" :width="actionColumnWidth" :show-overflow="false" :title="$t('common.operation')">
            <template #default="{ row }">
              <a-space :size="2">
                <template #separator>
                  <a-divider type="vertical" />
                </template>
                <a-button
                  v-if="hasPermission(PermCodes.Device.Virtual.MANAGE)"
                  type="link"
                  size="small"
                  @click="handleEdit(row)"
                >
                  {{ $t('common.edit') }}
                </a-button>
                <a-dropdown v-if="hasPermission(PermCodes.Device.Virtual.MANAGE)" :menu="getActionMenu(row)">
                  <a-button type="link" size="small">
                    {{ $t('common.more') }}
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

    <DeviceVirtualGenerateDrawer ref="generateRef" @ok="handleGenerateOk" />

    <VirtualDeviceEditDrawer ref="editRef" @ok="queryPage" />

    <!-- 绑定商户弹窗(传虚拟设备 API) -->
    <DeviceBindMerchantModal ref="bindMerchantRef" :api="VirtualDeviceApi" @ok="queryPage" />

    <!-- 激活二维码弹窗(扫码完成设备绑定) -->
    <ActivationQrModal ref="activationQrRef" />

    <!-- 试播/试打弹窗(参数化: 金额/收款方式/输出模式/单号/版式; 试播为真下发, 弹窗内另附预计播报文案) -->
    <DeviceTestDialog
      v-model:open="testOpen"
      :device-id="testDevice?.id || undefined"
      :device-no="testDevice?.deviceNo ?? undefined"
      :fetch-speech="fetchTestSpeech"
      :mode="testMode"
      :submit="submitTest"
    />
  </div>
</template>
