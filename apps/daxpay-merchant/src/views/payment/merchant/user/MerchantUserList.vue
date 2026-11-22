<script lang="ts" setup>
  import type { MenuProps } from 'antdv-next';
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import { computed, onMounted, ref } from 'vue';

  import { $t } from '@vben/locales';
  import { useUserStore } from '@vben/stores';

  import { IconifyIcon } from '@vben-core/icons';

  import { useActionColumnWidth } from '@daxpay/ui-biz/hooks/useActionColumnWidth';

  import { MerchantUserApi, type MerchantUserResult } from '#/api/payment/merchant/merchant-user.api';
  import { BQuery, type QueryField } from '#/components/query';
  import { ResetPasswordModal } from '#/components/reset-password';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';
  import { useMerchantContextStore } from '#/store/merchant-context';

  import MerchantUserAdd from './add/MerchantUserAdd.vue';
  import MerchantUserEdit from './edit/MerchantUserEdit.vue';
  import MerchantUserInfo from './info/MerchantUserInfo.vue';
  import MerchantUserRoleAssign from './role/MerchantUserRoleAssign.vue';

  defineOptions({ name: 'MerchantUserList' });

  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  const actionColumnWidth = useActionColumnWidth(180);

  // 当前登录账号: 任何人不能删除自己(后端同口径拦截), 行级禁用防呆
  const userStore = useUserStore();
  const currentUserId = computed(() => userStore.userInfo?.id);

  // 商户上下文(登录态即可读, 不依赖 merchant:info:view)
  const ctxStore = useMerchantContextStore();

  // 当前商户号（取商户上下文，不走 URL）
  const mchNo = ref('');

  // 表格引用
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();
  const userAddRef = ref();
  const userEditRef = ref();
  const userInfoRef = ref();
  const userResetPasswordRef = ref();
  const userRoleAssignRef = ref();

  // 加载状态
  const loading = ref(false);

  // 表格数据
  const tableData = ref<MerchantUserResult[]>([]);

  // 选中的行
  const selectedRows = ref<MerchantUserResult[]>([]);

  // 查询条件
  const queryForm = ref<Record<string, any>>({});

  // 用户状态下拉选项
  const statusOptions = computed(() => [
    // 正常
    { label: $t('iam.user.status.normal'), value: 'normal' },
    // 锁定
    { label: $t('iam.user.status.lock'), value: 'lock' },
    // 封禁
    { label: $t('iam.user.status.ban'), value: 'ban' },
  ]);

  // 查询字段配置
  const queryFields = computed<QueryField[]>(() => [
    { field: 'name', name: $t('iam.user.field.name'), placeholder: $t('common.pleaseInput') },
    { field: 'account', name: $t('iam.user.field.account'), placeholder: $t('common.pleaseInput') },
    { field: 'status', type: 'list', name: $t('iam.user.field.status'), selectList: statusOptions.value },
  ]);

  // 分页配置
  const pageConfig = ref({
    currentPage: 1,
    pageSize: 20,
    total: 0,
  });

  onMounted(async () => {
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    // 后端 page 不强制 mchNo，商户端必须显式传入当前商户号，避免跨商户串数据
    await ctxStore.load();
    mchNo.value = ctxStore.mchNo;
    if (!mchNo.value) {
      message.error($t('common.loadFailed'));
      return;
    }
    queryPage();
  });

  /**
   * 查询分页数据
   */
  function queryPage() {
    if (!mchNo.value) {
      return;
    }
    loading.value = true;
    MerchantUserApi.page({
      current: pageConfig.value.currentPage,
      size: pageConfig.value.pageSize,
      mchNo: mchNo.value,
      ...queryForm.value,
    })
      .then((res) => {
        tableData.value = res.data?.records || [];
        pageConfig.value.total = Number(res.data?.total) || 0;
        // 翻页/重查后清空勾选: 批量动作只作用于当前页勾选
        xTable.value?.clearCheckboxRow();
        selectedRows.value = [];
      })
      .finally(() => {
        loading.value = false;
      });
  }

  /**
   * 重置查询
   */
  function resetQuery() {
    queryForm.value = {};
    pageConfig.value.currentPage = 1;
    queryPage();
  }

  /**
   * 分页变化
   */
  function handlePageChange({ currentPage, pageSize }: any) {
    pageConfig.value.currentPage = currentPage;
    pageConfig.value.pageSize = pageSize;
    queryPage();
  }

  /**
   * 复选框变化
   */
  function handleCheckboxChange() {
    const records = xTable.value?.getCheckboxRecords() || [];
    selectedRows.value = records;
  }

  /**
   * 新增
   */
  function handleAdd() {
    userAddRef.value?.show(mchNo.value);
  }

  /**
   * 编辑
   */
  function handleEdit(row: MerchantUserResult) {
    userEditRef.value?.show(row.id);
  }

  /**
   * 查看详情
   */
  function handleView(row: MerchantUserResult) {
    userInfoRef.value?.show(row.id);
  }

  /**
   * 渲染角色展示名: roleName 存 i18nKey, 缺失或语言包无对应项时回退角色编码
   */
  function getRoleDisplay(row: MerchantUserResult) {
    if (!row.roleName) {
      return '-';
    }
    const text = $t(row.roleName);
    return text && text !== row.roleName ? text : row.roleCode || row.roleName;
  }

  /**
   * 获取更多操作菜单配置
   */
  function getActionMenu(row: MerchantUserResult): MenuProps {
    const canManage = hasPermission(PermCodes.Merchant.User.MANAGE);
    const items: MenuProps['items'] = [];
    if (canManage) {
      items.push(
        {
          key: 'assignRole',
          // 分配角色; 商户管理员角色固定不可变更
          label: $t('iam.user.action.assignRole'),
          disabled: row.administrator,
        },
        {
          key: 'resetPassword',
          // 重置密码
          label: $t('iam.user.action.resetPassword'),
        },
        { type: 'divider' },
        {
          key: 'ban',
          // 封禁; 商户管理员不可封禁(封禁会导致商户失管)
          label: $t('iam.user.action.ban'),
          disabled: row.status === 'ban' || row.administrator,
          danger: true,
        },
        {
          key: 'unlock',
          // 解锁
          label: $t('iam.user.action.unlock'),
          // 后端 unlock 无条件置为 NORMAL，对 lock/ban 均生效
          disabled: row.status === 'normal',
        },
        { type: 'divider' },
        {
          key: 'delete',
          // 删除(注销式, 不可恢复); 主管理员与主体绑定、当前登录账号均不可删, 行级前置禁用防呆
          label: $t('common.delete'),
          danger: true,
          disabled: row.administrator || String(row.id) === String(currentUserId.value),
        },
      );
    }
    return {
      items,
      onClick: ({ key }: { key: string }) => {
        switch (key) {
          case 'assignRole': {
            handleAssignRole(row);
            break;
          }
          case 'ban': {
            handleBan([row.id!]);
            break;
          }
          case 'delete': {
            handleDelete(row);
            break;
          }
          case 'resetPassword': {
            handleResetPassword([row.id!]);
            break;
          }
          case 'unlock': {
            handleUnlock([row.id!]);
            break;
          }
        }
      },
    };
  }

  /**
   * 获取批量操作菜单配置
   */
  function getBatchActionMenu(): MenuProps {
    return {
      items: [
        {
          key: 'ban',
          // 批量封禁
          label: $t('iam.user.action.batchBan'),
          disabled: selectedRows.value.length === 0,
          danger: true,
        },
        {
          key: 'unlock',
          // 批量解锁
          label: $t('iam.user.action.batchUnlock'),
          disabled: selectedRows.value.length === 0,
        },
        {
          key: 'resetPassword',
          // 批量重置密码
          label: $t('iam.user.action.batchResetPassword'),
          disabled: selectedRows.value.length === 0,
        },
      ],
      onClick: ({ key }: { key: string }) => {
        const userIds = selectedRows.value.map((row) => row.id!);
        switch (key) {
          case 'ban': {
            handleBan(userIds);
            break;
          }
          case 'resetPassword': {
            handleResetPassword(userIds);
            break;
          }
          case 'unlock': {
            handleUnlock(userIds);
            break;
          }
        }
      },
    };
  }

  /**
   * 分配角色
   */
  function handleAssignRole(row: MerchantUserResult) {
    userRoleAssignRef.value?.show(row.id);
  }

  /**
   * 封禁
   */
  function handleBan(userIds: string[]) {
    // 商户管理员不可封禁(后端同样拦截, 前置校验避免整批报错)
    const adminNames = selectedRows.value
      .filter((row) => row.administrator && userIds.includes(row.id!))
      .map((row) => row.name);
    if (adminNames.length > 0) {
      message.warning($t('iam.user.action.banAdminRejected', { names: adminNames.join('、') }));
      return;
    }
    confirm({
      title: $t('common.confirm'),
      content: $t('iam.user.action.confirmBan'),
      okText: $t('common.okText'),
      cancelText: $t('common.cancelText'),
      onOk: async () => {
        await (userIds.length === 1 ? MerchantUserApi.ban(userIds[0]!) : MerchantUserApi.banBatch(userIds));
        message.success($t('common.success'));
        queryPage();
      },
    });
  }

  /**
   * 解锁
   */
  function handleUnlock(userIds: string[]) {
    confirm({
      title: $t('common.confirm'),
      content: $t('iam.user.action.confirmUnlock'),
      okText: $t('common.okText'),
      cancelText: $t('common.cancelText'),
      onOk: async () => {
        await (userIds.length === 1 ? MerchantUserApi.unlock(userIds[0]!) : MerchantUserApi.unlockBatch(userIds));
        message.success($t('common.success'));
        queryPage();
      },
    });
  }

  /**
   * 重置密码
   */
  function handleResetPassword(userIds: string[]) {
    userResetPasswordRef.value?.show(userIds);
  }

  // 删除确认弹窗(输入用户姓名确认, 与运营端删除用户同款强确认强度)
  const deleteTarget = ref<MerchantUserResult>({});
  const deleteOpen = ref(false);
  const deleteConfirmName = ref('');
  const deleteSubmitting = ref(false);

  /**
   * 打开删除确认弹窗(注销式删除, 输入姓名一致才可执行)
   */
  function handleDelete(row: MerchantUserResult) {
    deleteTarget.value = row;
    deleteConfirmName.value = '';
    deleteOpen.value = true;
  }

  /**
   * 提交删除商户用户(注销+脱敏+踢线, 成功后刷新列表)
   */
  function handleDeleteSubmit() {
    deleteSubmitting.value = true;
    MerchantUserApi.delete(deleteTarget.value.id!)
      .then(() => {
        message.success($t('common.deleteSuccess'));
        deleteOpen.value = false;
        queryPage();
      })
      .finally(() => {
        deleteSubmitting.value = false;
      });
  }

  /**
   * 获取状态颜色
   */
  function getStatusColor(status: string) {
    const colorMap: Record<string, string> = {
      normal: 'green',
      lock: 'orange',
      ban: 'red',
    };
    return colorMap[status] || 'default';
  }

  /**
   * 获取状态标签
   */
  function getStatusLabel(status: string) {
    const labelMap: Record<string, string> = {
      // 正常
      normal: $t('iam.user.status.normal'),
      // 锁定
      lock: $t('iam.user.status.lock'),
      // 封禁
      ban: $t('iam.user.status.ban'),
    };
    return labelMap[status] || status;
  }
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <a-card>
      <!-- 查询表单 -->
      <BQuery :fields="queryFields" :query-params="queryForm" @query="queryPage" @reset="resetQuery" />
    </a-card>

    <div class="mt-4">
      <a-card>
        <vxe-toolbar ref="xToolbar" custom refresh :refresh-options="{ queryMethod: queryPage }">
          <template #buttons>
            <a-space>
              <a-button v-if="hasPermission(PermCodes.Merchant.User.MANAGE)" type="primary" @click="handleAdd">
                {{ $t('common.add') }}
              </a-button>
              <a-dropdown v-if="hasPermission(PermCodes.Merchant.User.MANAGE)" :menu="getBatchActionMenu()">
                <a-button>
                  {{ $t('common.operation') }}
                  <IconifyIcon icon="ant-design:down-outlined" class="inline" />
                </a-button>
              </a-dropdown>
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
          <vxe-column type="checkbox" width="60" />
          <vxe-column field="name" :title="$t('iam.user.field.name')" min-width="120">
            <template #default="{ row }">
              <a
                v-if="hasPermission(PermCodes.Merchant.User.VIEW)"
                href="javascript:"
                class="vben-link"
                @click="handleView(row)"
              >
                {{ row.name }}
              </a>
              <span v-else>{{ row.name }}</span>
            </template>
          </vxe-column>
          <!-- 身份(主管理员金色标签; 普通用户蓝色角色标签) -->
          <vxe-column
            field="administrator"
            :title="$t('payment.merchant.user.field.identity')"
            width="110"
            align="center"
          >
            <template #default="{ row }">
              <a-tag v-if="row.administrator" color="gold">{{ $t('iam.user.field.administrator') }}</a-tag>
              <a-tag v-else-if="row.roleName" color="blue">{{ getRoleDisplay(row) }}</a-tag>
              <span v-else>-</span>
            </template>
          </vxe-column>
          <vxe-column field="account" :title="$t('iam.user.field.account')" min-width="120" />
          <vxe-column field="email" :title="$t('iam.user.field.email')" min-width="150">
            <template #default="{ row }">
              {{ row.email || $t('common.none') }}
            </template>
          </vxe-column>
          <vxe-column field="status" :title="$t('iam.user.field.status')" min-width="100" align="center">
            <template #default="{ row }">
              <a-tag :color="getStatusColor(row.status)">
                {{ getStatusLabel(row.status) }}
              </a-tag>
            </template>
          </vxe-column>
          <vxe-column field="createTime" :title="$t('common.createTime')" min-width="160" formatter="formatDateTime" />
          <vxe-column fixed="right" :width="actionColumnWidth" :show-overflow="false" :title="$t('common.operation')">
            <template #default="{ row }">
              <a-space :size="2">
                <template #separator>
                  <a-divider type="vertical" />
                </template>
                <a-button
                  v-if="hasPermission(PermCodes.Merchant.User.MANAGE)"
                  type="link"
                  size="small"
                  @click="handleEdit(row)"
                >
                  {{ $t('common.edit') }}
                </a-button>
                <a-dropdown v-if="hasPermission(PermCodes.Merchant.User.MANAGE)" :menu="getActionMenu(row)">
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

    <MerchantUserAdd ref="userAddRef" @ok="queryPage" />
    <MerchantUserEdit ref="userEditRef" @ok="queryPage" />
    <MerchantUserInfo ref="userInfoRef" />
    <ResetPasswordModal
      ref="userResetPasswordRef"
      :restart-password="MerchantUserApi.restartPassword"
      :restart-password-batch="MerchantUserApi.restartPasswordBatch"
      @ok="queryPage"
    />
    <MerchantUserRoleAssign ref="userRoleAssignRef" @ok="queryPage" />

    <!-- 删除确认: 输入用户姓名才可执行(强确认, 与运营端同款范式) -->
    <a-modal
      v-model:open="deleteOpen"
      :title="$t('payment.merchant.user.deleteModal.title')"
      :confirm-loading="deleteSubmitting"
      :ok-text="$t('payment.merchant.user.deleteModal.okText')"
      :cancel-text="$t('common.cancelText')"
      :ok-button-props="{ danger: true, disabled: deleteConfirmName !== deleteTarget.name }"
      @cancel="deleteOpen = false"
      @ok="handleDeleteSubmit"
    >
      <div class="space-y-3">
        <a-alert
          type="error"
          show-icon
          :message="$t('payment.merchant.user.deleteModal.alertTitle')"
          :description="$t('payment.merchant.user.deleteModal.alertDesc')"
        />
        <div>
          {{ $t('payment.merchant.user.deleteModal.inputTip', { name: deleteTarget.name }) }}
        </div>
        <a-input
          v-model:value="deleteConfirmName"
          :placeholder="$t('payment.merchant.user.deleteModal.placeholder')"
          allow-clear
          @press-enter="deleteConfirmName === deleteTarget.name && !deleteSubmitting && handleDeleteSubmit()"
        />
      </div>
    </a-modal>
  </div>
</template>
