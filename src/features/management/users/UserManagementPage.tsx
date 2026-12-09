// src/features/management/users/UserManagementPage.tsx
// Usuarios: crear, editar, activar o desactivar y cambiar contraseñas.
// Los usuarios no se eliminan: se desactivan, así sus ventas y registros se mantienen.

import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import type { Profile, Role } from '../../../types';
import { useStores, useProfiles, useSetUserActive, useWarehouses } from '../../../hooks/queries';
import { useActor } from '../../../hooks/useActor';
import { getErrorMessage } from '../../../lib/errors';
import { ROLE_LABELS } from '../../../lib/labels';
import { getUserPermissions, isSuperAdminEmail } from '../../../lib/permissions';
import { Modal } from '../../../components/ui/Modal';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { PageHeader } from '../../../components/ui/PageHeader';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Button } from '../../../components/ui/Button';
import { IconButton } from '../../../components/ui/IconButton';
import { Badge } from '../../../components/ui/Badge';
import { Avatar } from '../../../components/ui/Avatar';
import { Switch } from '../../../components/ui/Switch';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { UserForm } from './components/UserForm';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import styles from './UserManagementPage.module.css';

type StatusFilter = 'all' | 'active' | 'inactive';

const displayName = (user: Profile) => user.full_name || user.email || 'Sin nombre';

const ROLE_BADGES: Record<Role, { tone: 'brand' | 'accent' | 'success'; icon: string }> = {
  admin: { tone: 'brand', icon: 'bx-shield-quarter' },
  vendedor: { tone: 'accent', icon: 'bx-user' },
  almacenero: { tone: 'success', icon: 'bx-package' },
};

/* Avatar, nombre y correo en una sola celda (en celular es el título de la tarjeta) */
const UserCell = ({ user, isSelf }: { user: Profile; isSelf: boolean }) => (
  <span className={`${styles.userCell} ${user.is_active ? '' : styles.inactive}`}>
    <Avatar name={displayName(user)} />
    <span className={styles.userText}>
      <span className={styles.userName}>
        {displayName(user)}
        {isSelf && <span className={styles.tag}>Tú</span>}
        {isSuperAdminEmail(user.email) && (
          <span className={styles.tag} title="Administrador principal: el único que modifica a otros administradores">
            <i className="bx bx-crown" aria-hidden="true" /> Principal
          </span>
        )}
      </span>
      {user.email && <span className={styles.userEmail}>{user.email}</span>}
    </span>
  </span>
);

export const UserManagementPage = () => {
  const actor = useActor();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [passwordUser, setPasswordUser] = useState<Profile | null>(null);
  const [toggleUser, setToggleUser] = useState<Profile | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const { data: users = [], isLoading, error, refetch } = useProfiles();
  const { data: stores = [], isLoading: storesLoading } = useStores();
  const { data: warehouses = [], isLoading: warehousesLoading } = useWarehouses();
  const setUserActive = useSetUserActive();

  const activeCount = users.filter((user) => user.is_active).length;
  const inactiveCount = users.length - activeCount;
  const visibleUsers = users.filter((user) =>
    statusFilter === 'all' ? true : statusFilter === 'active' ? user.is_active : !user.is_active
  );

  const columns = useMemo<DataTableColumn<Profile>[]>(() => {
    const storeNames = new Map(stores.map((store) => [store.id, store.name]));
    const warehouseNames = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse.name]));

    /* Vendedor: su tienda · Almacenero: su almacén · Admin: todo */
    const renderAssignment = (user: Profile) => {
      if (user.role === 'admin') return <span className={styles.muted}>Todas las tiendas</span>;
      if (user.role === 'almacenero' && user.warehouse_id) {
        return warehouseNames.get(user.warehouse_id) ?? 'Almacén desconocido';
      }
      if (user.role === 'vendedor' && user.store_id) {
        return storeNames.get(user.store_id) ?? 'Tienda desconocida';
      }
      return <Badge tone="warning" icon="bx-error">Sin asignar</Badge>;
    };

    return [
      {
        key: 'user',
        header: 'Usuario',
        width: '38%',
        mobile: 'title',
        render: (user) => <UserCell user={user} isSelf={user.id === actor?.id} />,
      },
      {
        key: 'role',
        header: 'Rol',
        render: (user) => (
          <Badge tone={ROLE_BADGES[user.role].tone} icon={ROLE_BADGES[user.role].icon}>
            {ROLE_LABELS[user.role]}
          </Badge>
        ),
      },
      {
        key: 'assignment',
        header: 'Asignado a',
        render: renderAssignment,
      },
      {
        key: 'status',
        header: 'Estado',
        render: (user) => {
          const permissions = getUserPermissions(actor, user);
          return (
            <span className={styles.status} title={permissions.toggleLockedReason ?? undefined}>
              <Switch
                size="sm"
                checked={user.is_active}
                disabled={!permissions.canToggleActive}
                ariaLabel={`${displayName(user)}: ${user.is_active ? 'activo' : 'inactivo'}`}
                onChange={() => setToggleUser(user)}
              />
              <span className={user.is_active ? styles.statusOn : styles.statusOff}>
                {user.is_active ? 'Activo' : 'Inactivo'}
              </span>
            </span>
          );
        },
      },
    ];
  }, [stores, warehouses, actor]);

  const handleOpenCreateModal = () => {
    setEditingUser(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (user: Profile) => {
    setEditingUser(user);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingUser(null);
  };

  const handleConfirmToggle = async () => {
    if (!toggleUser) return;
    const nextActive = !toggleUser.is_active;
    try {
      await setUserActive.mutateAsync({ id: toggleUser.id, isActive: nextActive });
      toast.success(nextActive ? 'Usuario activado.' : 'Usuario desactivado.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setToggleUser(null);
    }
  };

  const subtitle = isLoading
    ? 'Cargando…'
    : `${users.length} ${users.length === 1 ? 'usuario' : 'usuarios'}` +
      (inactiveCount > 0 ? ` · ${inactiveCount} ${inactiveCount === 1 ? 'desactivado' : 'desactivados'}` : '');

  const deactivating = toggleUser?.is_active ?? false;

  return (
    <div>
      <PageHeader
        title="Usuarios"
        subtitle={!error && subtitle}
        actions={
          <Button icon="bx-user-plus" onClick={handleOpenCreateModal} iconOnlyOnMobile>
            Añadir usuario
          </Button>
        }
      />

      {error ? (
        <EmptyState
          tone="danger"
          icon="bx-error-circle"
          title="No se pudieron cargar los usuarios"
          description={error.message}
          action={
            <Button variant="secondary" icon="bx-refresh" onClick={() => refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : (
        <>
          {inactiveCount > 0 && (
            <div className={styles.toolbar}>
              <SegmentedControl
                options={[
                  { value: 'all' as const, label: `Todos (${users.length})` },
                  { value: 'active' as const, label: `Activos (${activeCount})` },
                  { value: 'inactive' as const, label: `Desactivados (${inactiveCount})` },
                ]}
                value={statusFilter}
                onChange={setStatusFilter}
                ariaLabel="Filtrar por estado"
              />
            </div>
          )}

          <DataTable
            caption="Usuarios"
            columns={columns}
            rows={visibleUsers}
            rowKey={(user) => user.id}
            loading={isLoading || storesLoading || warehousesLoading}
            actions={(user) => {
              const permissions = getUserPermissions(actor, user);
              if (!permissions.canEdit) {
                return (
                  <span className={styles.locked} title={permissions.lockedReason ?? undefined}>
                    <i className="bx bx-lock-alt" aria-hidden="true" />
                    Protegido
                    <span className="sr-only">: {permissions.lockedReason}</span>
                  </span>
                );
              }
              return (
                <>
                  <IconButton
                    icon="bx-key"
                    label={permissions.isSelf ? 'Cambiar mi contraseña' : `Cambiar la contraseña de ${displayName(user)}`}
                    tooltip="Contraseña"
                    variant="secondary"
                    size="sm"
                    onClick={() => setPasswordUser(user)}
                  />
                  <IconButton
                    icon="bx-pencil"
                    label={`Editar ${displayName(user)}`}
                    tooltip="Editar"
                    variant="brand"
                    size="sm"
                    onClick={() => handleOpenEditModal(user)}
                  />
                </>
              );
            }}
            empty={
              users.length > 0 ? (
                <EmptyState
                  icon="bx-filter-alt"
                  title={statusFilter === 'active' ? 'No hay usuarios activos' : 'No hay usuarios desactivados'}
                  action={
                    <Button variant="secondary" onClick={() => setStatusFilter('all')}>
                      Ver todos
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon="bx-group"
                  title="Aún no hay usuarios"
                  description="Crea las cuentas de tus vendedores y asígnales una tienda."
                  action={
                    <Button icon="bx-user-plus" onClick={handleOpenCreateModal}>
                      Añadir usuario
                    </Button>
                  }
                />
              )
            }
          />
        </>
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        title={editingUser ? 'Editar usuario' : 'Nuevo usuario'}
        description={
          editingUser
            ? 'Cambia el nombre, el rol, la tienda o el almacén asignado.'
            : 'Podrá ingresar con este correo y la contraseña temporal.'
        }
      >
        <UserForm userToEdit={editingUser} onUserSaved={handleCloseModal} onClose={handleCloseModal} />
      </Modal>

      <ChangePasswordModal
        user={passwordUser}
        isSelf={!!passwordUser && passwordUser.id === actor?.id}
        onClose={() => setPasswordUser(null)}
      />

      <ConfirmDialog
        isOpen={!!toggleUser}
        title={deactivating ? '¿Desactivar usuario?' : '¿Activar usuario?'}
        message={
          toggleUser &&
          (deactivating ? (
            <>
              <strong>{displayName(toggleUser)}</strong> no podrá iniciar sesión hasta que lo vuelvas a activar. Si
              ahora tiene la sesión abierta, ya no podrá vender ni usar la caja. Sus ventas y registros se mantienen.
            </>
          ) : (
            <>
              <strong>{displayName(toggleUser)}</strong> podrá volver a iniciar sesión con su contraseña de siempre.
            </>
          ))
        }
        confirmLabel={deactivating ? 'Desactivar' : 'Activar'}
        tone={deactivating ? 'danger' : 'primary'}
        icon={deactivating ? 'bx-user-x' : 'bx-user-check'}
        loading={setUserActive.isPending}
        onConfirm={handleConfirmToggle}
        onCancel={() => setToggleUser(null)}
      />
    </div>
  );
};