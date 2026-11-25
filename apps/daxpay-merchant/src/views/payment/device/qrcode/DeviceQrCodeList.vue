<script lang="ts" setup>
  import type { MenuProps } from 'antdv-next';
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import { computed, onMounted, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { AppSelect } from '@daxpay/ui-biz/components/app-select';
  import { ContextScopeAlert } from '@daxpay/ui-biz/components/context-scope-alert';
  import { StoreSelect } from '@daxpay/ui-biz/components/store-select';
  import { useActionColumnWidth } from '@daxpay/ui-biz/hooks/useActionColumnWidth';
  import { useContextScope } from '@daxpay/ui-biz/hooks/useContextScope';
  import { confirmExport } from '@daxpay/ui-biz/utils/export-download';

  import { DeviceQrCodeApi, type DeviceQrCodeResult } from '#/api/payment/device/qrcode.api';
  import { appOptionLoader, MchAppInfoApi } from '#/api/payment/merchant/mch-app-info.api';
  import { MchStoreInfoApi, storeOptionLoader } from '#/api/payment/merchant/store.api';
  import { QrCode } from '#/components/qrcode';
  import { BQuery, type QueryField, STORE } from '#/components/query';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';

  import DeviceQrCodeEdit from './DeviceQrCodeEdit.vue';

  defineOptions({ name: 'DeviceQrCodeList' });

  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  const actionColumnWidth = useActionColumnWidth(140);

  const loading = ref(false);
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();
  const editRef = ref<InstanceType<typeof DeviceQrCodeEdit>>();

  // 勾选行、导出与批量操作状态
  const selectedRows = ref<DeviceQrCodeResult[]>([]);
  const exporting = ref(false);
  const batchVisible = ref(false);
  const batchSaving = ref(false);
  const batchType = ref<'bindApp' | 'bindStore'>('bindApp');
  const batchValue = ref<string>();

  // 应用/门店下拉选项(商户端由登录态隔离, 无需传 mchNo)
  const appOptions = ref<{ label: string; value: string }[]>([]);
  const storeOptions = ref<{ label: string; value: string }[]>([]);

  /**
   * 加载应用/门店下拉(批量绑定时选择目标归属)
   */
  function loadSelectOptions() {
    MchAppInfoApi.enableList().then(({ data }) => {
      appOptions.value = (data || []).map((item) => ({
        label: item.appName ? `${item.appName} (${item.appId})` : item.appId!,
        value: item.appId!,
      }));
    });
    MchStoreInfoApi.page({ current: 1, size: 200 }).then(({ data }) => {
      storeOptions.value = (data?.records || []).map((item) => ({
        label: item.storeName ? `${item.storeName} (${item.storeNo})` : item.storeNo!,
        value: item.storeNo!,
      }));
    });
  }

  const queryForm = ref<Record<string, any>>({});

  // 门店上下文: 门店工作台跳入时锁定门店筛选并前置回显, 重置只清其他筛选项,
  // 提示条「查看全部」是唯一退出出口(另开页签, 当前页签原样保留)。
  // 一个上下文 = 一个独立页签 = 一个独立组件实例(菜单 query_sync=false + keep_alive=true):
  // 页内不得改 URL, 退出上下文与认领后的跳转统一走 exitScope; 页签标题「主体名 · 菜单名」由 hook 处理, 本页不设置。
  const scope = useContextScope({
    routePath: '/mch/device/qrcode',
    entryKeys: ['storeNo'],
    queryForm,
    // 主体名称解析: 查不到(或无查看权限)时由 hook 回落为门店号
    resolveName: {
      // 门店名: 按门店号等值分页查询一次(后端 storeNo 为 EQ 条件); 下拉选项截断 200 条, 不复用
      storeNo: async (storeNo) => {
        const { data } = await MchStoreInfoApi.page({ current: 1, size: 1, storeNo });
        return data?.records?.[0]?.storeName;
      },
    },
    reload: () => {
      pageConfig.value.currentPage = 1;
      queryPage();
    },
  });
  // 作用域状态取成顶层绑定: ComputedRef 嵌在普通对象上不会被模板自动解包; 行为方法统一经 scope 调用
  const { active: scopeActive, scopeText } = scope;

  // 查询字段(商户号由后端强制隔离, 不提供 mchNo 条件)
  const queryFields = computed<QueryField[]>(() =>
    scope.applyLock([
      {
        type: STORE,
        field: 'storeNo',
        // 门店号
        name: $t('payment.device.qrcode.field.storeNo'),
        placeholder: $t('common.pleaseSelect'),
      },
      {
        type: 'string',
        field: 'batchNo',
        name: $t('payment.device.qrcode.field.batchNo'),
        placeholder: $t('common.pleaseInput'),
      },
      {
        type: 'string',
        field: 'code',
        name: $t('payment.device.qrcode.field.code'),
        placeholder: $t('common.pleaseInput'),
      },
      {
        type: 'string',
        field: 'name',
        name: $t('payment.device.qrcode.field.name'),
        placeholder: $t('common.pleaseInput'),
      },
      {
        type: 'list',
        field: 'programType',
        name: $t('payment.device.qrcode.field.programType'),
        placeholder: $t('common.pleaseSelect'),
        selectList: [
          { label: $t('payment.device.qrcode.programType.h5'), value: 'h5' },
          { label: $t('payment.device.qrcode.programType.mini_app'), value: 'mini_app' },
        ],
      },
      {
        type: 'list',
        field: 'amountType',
        name: $t('payment.device.qrcode.field.amountType'),
        placeholder: $t('common.pleaseSelect'),
        selectList: [
          { label: $t('payment.device.qrcode.amountType.random'), value: 'random' },
          { label: $t('payment.device.qrcode.amountType.fixed'), value: 'fixed' },
        ],
      },
      {
        type: 'list',
        field: 'status',
        name: $t('payment.device.qrcode.field.status'),
        placeholder: $t('common.pleaseSelect'),
        selectList: [
          { label: $t('payment.device.qrcode.status.enabled'), value: 'enabled' },
          { label: $t('payment.device.qrcode.status.disabled'), value: 'disabled' },
        ],
      },
    ]),
  );

  const pageConfig = ref({
    currentPage: 1,
    pageSize: 10,
    total: 0,
  });

  const tableData = ref<DeviceQrCodeResult[]>([]);

  // 查看码牌弹窗
  const codeVisible = ref(false);
  const qrCodeUrl = ref('');

  // 绑定码牌弹窗(码牌编号 + 可选归属: 应用/门店留空 = 支付时取默认值)
  const claimVisible = ref(false);
  const claimLoading = ref(false);
  const claimForm = ref<{ appId?: string; code?: string; storeNo?: string }>({});

  /**
   * 同步勾选行
   */
  function handleCheckboxChange() {
    selectedRows.value = (xTable.value?.getCheckboxRecords() || []) as DeviceQrCodeResult[];
  }

  /**
   * 分页查询码牌列表
   */
  function queryPage() {
    loading.value = true;
    DeviceQrCodeApi.page({
      current: pageConfig.value.currentPage,
      size: pageConfig.value.pageSize,
      ...queryForm.value,
    })
      .then((res) => {
        tableData.value = res.data.records || [];
        pageConfig.value.total = Number(res.data.total) || 0;
        // 翻页/刷新后清空勾选, 避免批量操作作用到已不可见的行
        xTable.value?.clearCheckboxRow();
        selectedRows.value = [];
        loading.value = false;
      })
      .catch(() => {
        loading.value = false;
      });
  }

  /** 重置: 只清其他筛选项, 保留门店锁定值(退出上下文走提示条「查看全部」) */
  function resetQuery() {
    scope.resetQuery();
    pageConfig.value.currentPage = 1;
    queryPage();
  }

  /**
   * 查看全部: 在新页签打开不带门店参数的本页(已有则激活), 当前带参页签原样保留(不清筛选、不改标题、不重查)
   */
  function handleShowAll() {
    void scope.exitScope();
  }

  function handlePageChange({ currentPage, pageSize }: any) {
    pageConfig.value.currentPage = currentPage;
    pageConfig.value.pageSize = pageSize;
    queryPage();
  }

  onMounted(() => {
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    // URL 上下文(storeNo)预置已由 useContextScope 在 setup 阶段完成(锁定并回显), 这里只发起首次查询
    loadSelectOptions();
    queryPage();
  });

  function handleEdit(row: DeviceQrCodeResult) {
    editRef.value?.showEdit(row);
  }

  /**
   * 导出码牌清单(时间列由后端按当前用户时区格式化)
   *
   * 勾选优先: 有勾选行只导勾选行(忽略其余筛选条件), 无勾选按当前查询条件全量导出。
   */
  async function handleExport() {
    const checkedIds = selectedRows.value
      .map((row) => row.id)
      .filter(Boolean)
      .join(',');
    // 重操作, 先二次确认并复核导出范围的数据量
    const confirmed = checkedIds
      ? await confirmExport(checkedIds.split(',').length, $t('payment.common.export.scopeSelected'))
      : await confirmExport(pageConfig.value.total);
    if (!confirmed) {
      return;
    }
    exporting.value = true;
    // 失败提示已由 downloadExportFile 统一弹出, 此处只复位按钮状态
    await DeviceQrCodeApi.exportExcel(queryForm.value, checkedIds || undefined, {
      fileName: `${$t('payment.device.qrcode.exportFileName')}.xlsx`,
      failedText: $t('payment.device.qrcode.exportFailed'),
    }).finally(() => {
      exporting.value = false;
    });
  }

  /**
   * 取勾选 id, 无勾选时提示
   */
  function getSelectedIds(): null | string[] {
    const ids = selectedRows.value.map((row) => row.id!).filter(Boolean);
    if (ids.length === 0) {
      message.warning($t('payment.device.qrcode.selectRequired'));
      return null;
    }
    return ids;
  }

  /**
   * 打开批量绑定应用/门店弹窗
   */
  function handleBindBatch(type: 'bindApp' | 'bindStore') {
    if (!getSelectedIds()) {
      return;
    }
    batchType.value = type;
    batchValue.value = undefined;
    batchVisible.value = true;
  }

  /**
   * 提交批量绑定(应用空=默认应用由编辑页处理, 批量须显式选择)
   */
  async function handleBatchOk() {
    const ids = getSelectedIds();
    if (!ids) {
      return;
    }
    if (!batchValue.value) {
      message.warning(
        batchType.value === 'bindApp'
          ? $t('payment.device.qrcode.pleaseSelectApp')
          : $t('payment.device.qrcode.pleaseSelectStore'),
      );
      return;
    }
    batchSaving.value = true;
    try {
      const request =
        batchType.value === 'bindApp'
          ? DeviceQrCodeApi.bindApp({ ids, appId: batchValue.value })
          : DeviceQrCodeApi.bindStore({ ids, storeNo: batchValue.value });
      await request;
      message.success($t('common.operationSuccess'));
      batchVisible.value = false;
      queryPage();
    } finally {
      batchSaving.value = false;
    }
  }

  /**
   * 批量解绑应用/门店(保留另一方归属)
   */
  function handleUnbindBatch(type: 'unbindApp' | 'unbindStore') {
    const ids = getSelectedIds();
    if (!ids) {
      return;
    }
    confirm({
      content:
        type === 'unbindApp'
          ? $t('payment.device.qrcode.confirmUnbindApp')
          : $t('payment.device.qrcode.confirmUnbindStore'),
      onOk() {
        const request = type === 'unbindApp' ? DeviceQrCodeApi.unbindApp(ids) : DeviceQrCodeApi.unbindStore(ids);
        return request.then(() => {
          message.success($t('common.operationSuccess'));
          queryPage();
        });
      },
    });
  }

  /**
   * 工具栏批量操作菜单(应用/门店归属批量调整)
   */
  function getBatchActionMenu(): MenuProps {
    return {
      items: [
        { key: 'bindApp', label: $t('payment.device.qrcode.bindApp') },
        { key: 'unbindApp', label: $t('payment.device.qrcode.unbindApp') },
        { type: 'divider' },
        { key: 'bindStore', label: $t('payment.device.qrcode.bindStore') },
        { key: 'unbindStore', label: $t('payment.device.qrcode.unbindStore') },
      ],
      onClick: ({ key }: { key: string }) => {
        switch (key) {
          case 'bindApp': {
            handleBindBatch('bindApp');
            break;
          }
          case 'bindStore': {
            handleBindBatch('bindStore');
            break;
          }
          case 'unbindApp': {
            handleUnbindBatch('unbindApp');
            break;
          }
          case 'unbindStore': {
            handleUnbindBatch('unbindStore');
            break;
          }
        }
      },
    };
  }

  /**
   * 打开绑定码牌弹窗(平台空白码 → 当前商户名下, 每次进入重置表单)
   */
  function handleClaimOpen() {
    claimForm.value = {};
    claimVisible.value = true;
  }

  /**
   * 提交绑定(应用/门店可选, 留空由后端按默认应用/默认门店兜底)
   *
   * 成功后的列表处理见 handleClaimSuccess, 归属取弹窗实际提交的门店值。
   */
  async function handleClaimOk() {
    const code = claimForm.value.code?.trim();
    if (!code) {
      message.warning($t('payment.device.qrcode.claimRequired'));
      return;
    }
    // 归属取弹窗实际提交的值: 判定与提交共用同一份, 避免口径不一
    const owner = { storeNo: claimForm.value.storeNo || undefined };
    claimLoading.value = true;
    try {
      await DeviceQrCodeApi.claim({
        code,
        appId: claimForm.value.appId || undefined,
        storeNo: owner.storeNo,
      });
      message.success($t('payment.device.qrcode.claimSuccess'));
      claimVisible.value = false;
      handleClaimSuccess(owner);
    } finally {
      claimLoading.value = false;
    }
  }

  /**
   * 认领成功后的列表处理: 按新码牌是否落在当前锁定范围分两种处理
   *
   * 页内不改 URL(一个上下文 = 一个独立页签):
   * - 在范围内: 清掉会挡住新码牌的手动门店筛选(不动锁定值)后重查当前页签
   * - 不在范围内(门店上下文里认领时改选了其它门店或留空): 当前页签原样不动, 弹确认框提供跳转——
   *   跳到新码牌所属门店的上下文页签; 未选门店时跳到全部码牌(均由 exitScope 在新页签打开)
   */
  function handleClaimSuccess(owner: Record<string, string | undefined>) {
    if (!scope.blockedByLock(owner)) {
      if (scope.clearManualFilters()) {
        message.info($t('components.contextScope.manualFilterCleared'));
      }
      queryPage();
      return;
    }
    const storeNo = owner.storeNo;
    const jumpText = storeNo
      ? $t('components.contextScope.outOfScopeJumpStore')
      : $t('components.contextScope.outOfScopeJumpAll');
    confirm({
      okText: $t('components.contextScope.goView'),
      cancelText: $t('components.contextScope.stayHere'),
      content: `${$t('components.contextScope.outOfScope', { scope: scopeText.value })}。${jumpText}`,
      // 未选门店时不带上下文键(查看全部码牌); 目标页签此前已打开时让它重查, 才能看到新码牌
      onOk() {
        return scope.exitScope(storeNo ? { storeNo } : undefined, { reload: true });
      },
    });
  }

  /**
   * 修改状态(启用/停用)
   */
  function handleChangeStatus(row: DeviceQrCodeResult, target: 'disabled' | 'enabled') {
    confirm({
      content:
        target === 'enabled' ? $t('payment.device.qrcode.confirmEnable') : $t('payment.device.qrcode.confirmDisable'),
      onOk() {
        return DeviceQrCodeApi.changeStatus(row.id!, target).then(() => {
          message.success($t('common.operationSuccess'));
          queryPage();
        });
      },
    });
  }

  /**
   * 查看码牌二维码(拉取完整扫码链接后弹窗展示)
   */
  function handleViewCode(row: DeviceQrCodeResult) {
    if (!row.code) {
      return;
    }
    DeviceQrCodeApi.getCodeLink(row.code).then((res) => {
      qrCodeUrl.value = res.data || '';
      codeVisible.value = true;
    });
  }

  /**
   * 复制码牌扫码链接
   */
  async function handleCopyCode() {
    if (!qrCodeUrl.value) {
      return;
    }
    try {
      await navigator.clipboard.writeText(qrCodeUrl.value);
      message.success($t('common.operationSuccess'));
    } catch {
      message.error($t('common.operationFailed'));
    }
  }

  // import 放最后避免循环依赖(参照项目惯例)
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <!-- 上下文提示: 仅在带参进入(门店被锁定)时显示, 页内手动筛选不触发; 锁定字段已前置, 「查看全部」在新页签打开, 当前页签原样保留 -->
    <div v-if="scopeActive" class="mb-4">
      <ContextScopeAlert @show-all="handleShowAll">
        {{
          $t('components.contextScope.alertBody', {
            scope: scopeText,
            target: $t('components.contextScope.targetQrCode'),
          })
        }}
      </ContextScopeAlert>
    </div>

    <a-card>
      <BQuery
        :fields="queryFields"
        :query-params="queryForm"
        :store-loader="storeOptionLoader"
        @query="queryPage"
        @reset="resetQuery"
      />
    </a-card>

    <div class="mt-4">
      <a-card>
        <vxe-toolbar ref="xToolbar" custom refresh :refresh-options="{ queryMethod: queryPage }">
          <template #buttons>
            <a-space>
              <!-- 绑定码牌: 平台分发的空白码牌按编号绑定到自己商户名下 -->
              <a-button v-if="hasPermission(PermCodes.Device.QrCode.MANAGE)" type="primary" @click="handleClaimOpen">{{
                $t('payment.device.qrcode.claim')
              }}</a-button>
              <!-- 批量操作: 应用/门店归属批量调整(商户归属划拨属运营端, 不在此) -->
              <a-dropdown
                v-if="hasPermission(PermCodes.Device.QrCode.MANAGE)"
                :disabled="selectedRows.length === 0"
                :menu="getBatchActionMenu()"
              >
                <a-button :disabled="selectedRows.length === 0">
                  {{ $t('payment.device.qrcode.batchActions') }}
                  <IconifyIcon icon="ant-design:down-outlined" class="inline" />
                </a-button>
              </a-dropdown>
              <a-button v-if="hasPermission(PermCodes.Device.QrCode.EXPORT)" :loading="exporting" @click="handleExport">
                {{ $t('payment.device.qrcode.export') }}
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
          <!-- 编码可点, 打开查看码牌弹窗 -->
          <vxe-column field="code" :title="$t('payment.device.qrcode.field.code')" :min-width="200">
            <template #default="{ row }">
              <a
                v-if="hasPermission(PermCodes.Device.QrCode.VIEW) && row.code"
                class="vben-link"
                @click="handleViewCode(row)"
                >{{ row.code }}</a
              >
              <span v-else>{{ row.code || '-' }}</span>
            </template>
          </vxe-column>
          <vxe-column field="name" :title="$t('payment.device.qrcode.field.name')" :min-width="140" />
          <!-- 码牌类型: h5 → /h, mini_app → /m -->
          <vxe-column
            field="programType"
            :title="$t('payment.device.qrcode.field.programType')"
            :min-width="110"
            align="center"
          >
            <template #default="{ row }">
              <a-tag v-if="row.programType === 'mini_app'" color="purple">
                {{ $t('payment.device.qrcode.programType.mini_app') }}
              </a-tag>
              <a-tag v-else color="blue">
                {{ $t('payment.device.qrcode.programType.h5') }}
              </a-tag>
            </template>
          </vxe-column>
          <vxe-column field="batchNo" :title="$t('payment.device.qrcode.field.batchNo')" :min-width="140">
            <template #default="{ row }">
              <span v-if="row.batchNo">{{ row.batchNo }}</span>
              <span v-else style="color: var(--text-color-placeholder)">-</span>
            </template>
          </vxe-column>
          <!-- 金额类型 + 固定金额合并: 固定显示金额, 自定义显示类型文案 -->
          <vxe-column
            field="amountType"
            :title="$t('payment.device.qrcode.amountLabel')"
            :min-width="120"
            align="center"
          >
            <template #default="{ row }">
              <span v-if="row.amountType === 'fixed' && row.fixedAmount">
                ¥{{ (row.fixedAmount / 100).toFixed(2) }}
              </span>
              <span v-else>{{ $t(`payment.device.qrcode.amountType.${row.amountType || 'random'}`) }}</span>
            </template>
          </vxe-column>
          <vxe-column field="status" :title="$t('payment.device.qrcode.field.status')" :min-width="100" align="center">
            <template #default="{ row }">
              <a-tag v-if="row.status === 'enabled'" color="green">
                {{ $t('payment.device.qrcode.status.enabled') }}
              </a-tag>
              <a-tag v-else color="default">
                {{ $t('payment.device.qrcode.status.disabled') }}
              </a-tag>
            </template>
          </vxe-column>
          <vxe-column
            field="createTime"
            :title="$t('payment.device.qrcode.field.createTime')"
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
                  v-if="hasPermission(PermCodes.Device.QrCode.MANAGE)"
                  type="link"
                  size="small"
                  @click="handleEdit(row)"
                  >{{ $t('common.edit') }}</a-button
                >
                <a-button
                  v-if="hasPermission(PermCodes.Device.QrCode.MANAGE) && row.status !== 'enabled'"
                  type="link"
                  size="small"
                  @click="handleChangeStatus(row, 'enabled')"
                  >{{ $t('payment.device.qrcode.enable') }}</a-button
                >
                <a-button
                  v-else-if="hasPermission(PermCodes.Device.QrCode.MANAGE) && row.status === 'enabled'"
                  type="link"
                  size="small"
                  @click="handleChangeStatus(row, 'disabled')"
                  >{{ $t('payment.device.qrcode.disable') }}</a-button
                >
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

    <DeviceQrCodeEdit ref="editRef" @ok="queryPage" />

    <!-- 批量绑定应用/门店弹窗: 一次调整勾选码牌的归属 -->
    <a-modal
      v-model:open="batchVisible"
      :title="$t('payment.device.qrcode.batchActions')"
      :width="480"
      :confirm-loading="batchSaving"
      :destroy-on-hidden="true"
      :mask-closable="false"
      @ok="handleBatchOk"
    >
      <a-form :label-col="{ span: 6 }" :wrapper-col="{ span: 16 }" class="form-compact">
        <a-form-item
          :label="
            batchType === 'bindApp' ? $t('payment.device.qrcode.field.app') : $t('payment.device.qrcode.field.store')
          "
          required
        >
          <a-select
            v-model:value="batchValue"
            :options="batchType === 'bindApp' ? appOptions : storeOptions"
            :placeholder="
              batchType === 'bindApp'
                ? $t('payment.device.qrcode.pleaseSelectApp')
                : $t('payment.device.qrcode.pleaseSelectStore')
            "
            show-search
            option-filter-prop="label"
          />
        </a-form-item>
      </a-form>
      <div class="px-2 text-xs text-muted-foreground">
        {{ $t('payment.device.qrcode.batchSelected', { count: selectedRows.length }) }}
      </div>
    </a-modal>

    <!-- 认领码牌弹窗: 输入码牌编号, 可选同时落应用/门店归属 -->
    <a-modal
      v-model:open="claimVisible"
      :title="$t('payment.device.qrcode.claimTitle')"
      :width="480"
      :confirm-loading="claimLoading"
      :destroy-on-hidden="true"
      :mask-closable="false"
      @ok="handleClaimOk"
    >
      <a-form layout="vertical" class="form-compact">
        <a-form-item :label="$t('payment.device.qrcode.field.code')" required>
          <a-input
            v-model:value="claimForm.code"
            :placeholder="$t('payment.device.qrcode.claimCodePlaceholder')"
            :maxlength="100"
            allow-clear
            @press-enter="handleClaimOk"
          />
          <!-- 扫码物料二维码或手输编号均可 -->
          <div class="mt-1 text-xs text-muted-foreground">{{ $t('payment.device.qrcode.claimTip') }}</div>
        </a-form-item>
        <!-- 可选归属: 留空则支付时使用默认应用/默认门店 -->
        <a-form-item :label="$t('payment.device.qrcode.field.app')">
          <AppSelect v-model="claimForm.appId" :loader="appOptionLoader" />
        </a-form-item>
        <a-form-item :label="$t('payment.device.qrcode.field.store')">
          <StoreSelect v-model="claimForm.storeNo" :loader="storeOptionLoader" />
        </a-form-item>
      </a-form>
      <!-- 应用/门店为可选归属: 留空则支付时使用默认应用/默认门店 -->
      <div class="px-2 text-xs text-muted-foreground">{{ $t('payment.device.qrcode.claimBindTip') }}</div>
    </a-modal>

    <!-- 查看码牌弹窗: 二维码 + 下方扫码地址 -->
    <a-modal
      v-model:open="codeVisible"
      :title="$t('payment.device.qrcode.qrCodeTitle')"
      :width="420"
      :footer="null"
      :destroy-on-hidden="true"
    >
      <div class="code-modal">
        <p class="code-tip">{{ $t('payment.device.qrcode.qrCodeTip') }}</p>
        <div v-if="qrCodeUrl" class="qr-card">
          <QrCode :value="qrCodeUrl" :width="250" :margin="0" />
        </div>
        <div class="code-url">{{ qrCodeUrl }}</div>
        <a-button type="primary" block :disabled="!qrCodeUrl" @click="handleCopyCode">
          {{ $t('payment.device.qrcode.copyLink') }}
        </a-button>
      </div>
    </a-modal>
  </div>
</template>

<style scoped>
  .code-modal {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
    padding: 8px 0 4px;
  }

  .code-tip {
    margin: 0;
    color: var(--text-color-secondary);
    font-size: 13px;
  }

  .qr-card {
    padding: 12px;
    background: #fff;
    border: 1px solid hsl(var(--border));
    border-radius: 8px;
  }

  .code-url {
    width: 100%;
    padding: 0 8px;
    color: var(--text-color-secondary);
    font-size: 12px;
    line-height: 1.5;
    text-align: center;
    word-break: break-all;
  }
</style>
