<script lang="ts" setup>
  import type { MenuProps } from 'antdv-next';
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import { computed, onMounted, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { ContextScopeAlert } from '@daxpay/ui-biz/components/context-scope-alert';
  import { NameNoCell } from '@daxpay/ui-biz/components/name-no-cell';
  import { useActionColumnWidth } from '@daxpay/ui-biz/hooks/useActionColumnWidth';
  import { useContextScope } from '@daxpay/ui-biz/hooks/useContextScope';
  import { confirmExport } from '@daxpay/ui-biz/utils/export-download';

  import { DeviceQrCodeApi, type DeviceQrCodeResult } from '#/api/payment/device/qrcode.api';
  import { MerchantApi, merchantOptionLoader } from '#/api/payment/merchant/merchant.api';
  import { MchStoreInfoApi, storeOptionLoader } from '#/api/payment/merchant/store.api';
  import { QrCode } from '#/components/qrcode';
  import { BQuery, type QueryField } from '#/components/query';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';

  import DeviceQrCodeBatchCreate from './DeviceQrCodeBatchCreate.vue';
  import DeviceQrCodeBindMerchant from './DeviceQrCodeBindMerchant.vue';
  import DeviceQrCodeEdit from './DeviceQrCodeEdit.vue';

  defineOptions({ name: 'DeviceQrCode' });

  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  const actionColumnWidth = useActionColumnWidth(180);

  const loading = ref(false);
  // 导出中标记(服务端为内存生成, 期间禁用按钮防重复提交)
  const exporting = ref(false);
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();
  const editRef = ref<InstanceType<typeof DeviceQrCodeEdit>>();
  const batchCreateRef = ref<InstanceType<typeof DeviceQrCodeBatchCreate>>();
  const bindMerchantRef = ref<InstanceType<typeof DeviceQrCodeBindMerchant>>();

  const queryForm = ref<Record<string, any>>({});
  // 上下文作用域: URL 带 mchNo/storeNo 进入时锁定商户/门店, 下级筛选保持可选; 菜单直连(无上下文参数)保持全部可选。
  // 一个上下文 = 一个独立页签 = 一个独立组件实例(菜单 query_sync=false + keep_alive=true):
  // 页内不得改 URL(会裂出新页签并重建实例), 退出上下文(查看全部/生成后跳转)统一走 exitScope 在新页签打开;
  // 页签标题「主体名 · 菜单名」由 hook 处理, 本页不设置。
  const scope = useContextScope({
    routePath: '/device/qrcode',
    entryKeys: ['mchNo', 'storeNo'],
    queryForm,
    resolveMerchant: (mchNo) => MerchantApi.findByMchNo(mchNo).then((res) => res.data),
    // 门店名(提示条与页签标题用): 按门店号精确查一次, 查不到或无权限时由 hook 回落为门店号
    resolveName: {
      storeNo: async (storeNo, values) => {
        const { data } = await MchStoreInfoApi.page({
          current: 1,
          size: 1,
          mchNo: values.mchNo,
          storeNo,
        });
        return data?.records?.[0]?.storeName || undefined;
      },
    },
    reload: () => {
      pageConfig.value.currentPage = 1;
      queryPage();
    },
  });
  // 作用域状态取成顶层绑定: ComputedRef 嵌在普通对象上不会被模板自动解包; 行为方法统一经 scope 调用
  const { active: scopeActive, applyLock, blockedByLock, clearManualFilters, exitScope, scopeText } = scope;
  // 勾选行
  const selectedRows = ref<DeviceQrCodeResult[]>([]);

  const queryFields = computed<QueryField[]>(() => {
    const fields: QueryField[] = [
      {
        type: 'merchant',
        field: 'mchNo',
        name: $t('payment.device.qrcode.field.merchant'),
      },
      {
        type: 'store',
        field: 'storeNo',
        // 门店
        name: $t('payment.device.qrcode.field.store'),
        placeholder: $t('common.pleaseSelect'),
        // 门店选择随商户级联(未选商户时可跨商户搜索)
        storeMchNo: queryForm.value.mchNo ? String(queryForm.value.mchNo) : undefined,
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
    ];

    return applyLock(fields);
  });

  const pageConfig = ref({
    currentPage: 1,
    pageSize: 10,
    total: 0,
  });

  const tableData = ref<DeviceQrCodeResult[]>([]);

  // 查看码牌弹窗
  const codeVisible = ref(false);
  const qrCodeUrl = ref('');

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
    // 锁定态只清可选字段, 保留上下文锁定值(不退出作用域)
    scope.resetQuery();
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
    // URL 上下文(mchNo/storeNo)预置已由 useContextScope 在 setup 阶段完成(锁定并回显), 这里只发起首次查询
    queryPage();
  });

  function handleBatchCreate() {
    batchCreateRef.value?.show();
  }

  /**
   * 批量生成完成: 新牌能否在当前锁定范围内可见决定处理方式
   *
   * 批量生成的码牌为未绑定商户/门店的库存牌(空值=未分配), 带上下文进入时必然落在锁定范围之外:
   * 当前页签原样不动, 弹确认框提供跳转(前往全局码牌台账, 由 exitScope 在新页签打开);
   * 菜单直连(无锁定)时清掉会挡住新牌的手动归属筛选, 按本批批次号刷新当前页签。
   */
  function handleBatchOk(payload?: { batchNo?: string }) {
    if (blockedByLock({})) {
      // 新牌不在当前锁定范围: 不动当前页签(筛选与数据保持原样), 由用户决定是否跳转查看
      confirm({
        okText: $t('components.contextScope.goView'),
        cancelText: $t('components.contextScope.stayHere'),
        content: `${$t('components.contextScope.outOfScope', { scope: scopeText.value })}。${$t('components.contextScope.outOfScopeJumpAll')}`,
        onOk() {
          // 库存牌无归属: 跳到全局台账; 目标页签此前已打开时让它重查, 才能看到新牌
          return exitScope(undefined, { reload: true });
        },
      });
      return;
    }
    pageConfig.value.currentPage = 1;
    if (payload?.batchNo) {
      queryForm.value.batchNo = payload.batchNo;
    }
    if (clearManualFilters()) {
      message.info($t('components.contextScope.manualFilterCleared'));
    }
    queryPage();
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

  function handleEdit(row: DeviceQrCodeResult) {
    editRef.value?.showEdit(row);
  }

  /**
   * 获取勾选 id, 无勾选时提示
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
   * 勾选中已绑定商户的行(可解绑; 再次绑定=覆盖原归属的换绑)
   */
  const boundRows = computed(() => selectedRows.value.filter((row) => row.mchNo));

  /**
   * 批量绑定商户(已绑定牌允许换绑, 弹窗内警示覆盖语义)
   */
  function handleBindMerchant() {
    const ids = getSelectedIds();
    if (!ids) {
      return;
    }
    bindMerchantRef.value?.show(ids, {
      boundCount: boundRows.value.length,
    });
  }

  /**
   * 批量解绑商户(仅已绑定牌生效, 未绑定牌跳过)
   */
  function handleUnbindMerchant() {
    const ids = getSelectedIds();
    if (!ids) {
      return;
    }
    if (boundRows.value.length === 0) {
      message.warning($t('payment.device.qrcode.unbindNoneBound'));
      return;
    }
    const skippedCount = selectedRows.value.length - boundRows.value.length;
    confirm({
      content:
        skippedCount > 0
          ? $t('payment.device.qrcode.confirmUnbindPartial', {
              skip: skippedCount,
              count: boundRows.value.length,
            })
          : $t('payment.device.qrcode.confirmUnbind'),
      onOk() {
        return DeviceQrCodeApi.unbindMerchant(ids).then(() => {
          message.success($t('common.operationSuccess'));
          queryPage();
        });
      },
    });
  }

  /**
   * 工具栏批量操作菜单(仅绑定/解绑商户; 应用/门店在绑商户弹窗可选)
   *
   * 解绑须勾选中含已绑定牌(均未绑定时置灰)
   */
  function getBatchActionMenu(): MenuProps {
    return {
      items: [
        { key: 'bindMerchant', label: $t('payment.device.qrcode.bindMerchant') },
        {
          key: 'unbindMerchant',
          label: $t('payment.device.qrcode.unbindMerchant'),
          danger: true,
          disabled: boundRows.value.length === 0,
        },
      ],
      onClick: ({ key }: { key: string }) => {
        if (key === 'bindMerchant') {
          handleBindMerchant();
        } else if (key === 'unbindMerchant') {
          handleUnbindMerchant();
        }
      },
    };
  }

  /**
   * 删除码牌
   */
  function handleDelete(row: DeviceQrCodeResult) {
    confirm({
      content: $t('payment.device.qrcode.confirmDelete'),
      onOk() {
        return DeviceQrCodeApi.delete(row.id!).then(() => {
          message.success($t('common.operationSuccess'));
          queryPage();
        });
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
    <!-- 上下文提示: 仅在带参进入(上下文键被锁定)时显示, 页内手动筛选不触发; 正文只描述锁定的主体, 锁定字段已前置, 「查看全部」在新页签打开全局台账、当前页签原样保留 -->
    <div v-if="scopeActive" class="mb-4">
      <ContextScopeAlert @show-all="exitScope()">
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
        :merchant-loader="merchantOptionLoader"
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
              <a-button
                v-if="hasPermission(PermCodes.Device.QrCode.MANAGE)"
                type="primary"
                @click="handleBatchCreate"
                >{{ $t('payment.device.qrcode.batchCreate') }}</a-button
              >
              <!-- 批量操作: 仅绑/解商户(应用/门店在绑商户弹窗可选) -->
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
          <!-- 编码可点, 打开查看码牌弹窗(替代操作列单独按钮) -->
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
          <!-- 商户: 已绑定名称(号)单行; 未绑定 tag -->
          <vxe-column field="mchName" :title="$t('payment.device.qrcode.field.merchant')" :min-width="160">
            <template #default="{ row }">
              <NameNoCell v-if="row.mchNo" :name="row.mchName" :no="row.mchNo" />
              <a-tag v-else color="default">{{ $t('payment.device.qrcode.unbound') }}</a-tag>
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
                <a-button
                  v-if="hasPermission(PermCodes.Device.QrCode.MANAGE)"
                  type="link"
                  size="small"
                  danger
                  @click="handleDelete(row)"
                  >{{ $t('common.delete') }}</a-button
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
    <DeviceQrCodeBatchCreate ref="batchCreateRef" @ok="handleBatchOk" />
    <DeviceQrCodeBindMerchant ref="bindMerchantRef" @ok="queryPage" />

    <!-- 查看码牌弹窗: 素二维码 + 下方扫码地址 -->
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
