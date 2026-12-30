import React, { useState } from 'react';
import { 
  Pill, 
  Plus, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Search, 
  Stethoscope, 
  Info,
  X,
  Pencil,
  Trash2,
  AlertCircle
} from 'lucide-react';
import { Card } from '../../common/Card';
import { Button } from '../../common/Button';
import { Badge } from '../../common/Badge';
import { Input } from '../../common/Input';
import { Medication, MedicationTimeOfDay } from '../../../types';
import { useAuth } from '../../../context/AuthContext';
import { normalizeTimeTo24Hour } from '../../../services/dbService';

const TIME_FILTER_OPTIONS = ['All', 'Morning', 'Afternoon', 'Evening', 'Bedtime'];

interface ActionResult {
  success: boolean;
  error?: string;
}

interface MedicationsViewProps {
  medications: Medication[];
  onMarkTaken: (id: string) => Promise<ActionResult>;
  onAddMedication: (med: Omit<Medication, 'id'>) => Promise<ActionResult>;
  onUpdateMedication: (med: Medication) => Promise<ActionResult>;
  onDeleteMedication: (id: string) => Promise<ActionResult>;
}

const toTimeInputValue = (displayTime: string): string => {
  const normalized = normalizeTimeTo24Hour(displayTime);
  return normalized ? normalized.slice(0, 5) : '08:00';
};

export const MedicationsView: React.FC<MedicationsViewProps> = ({
  medications,
  onMarkTaken,
  onAddMedication,
  onUpdateMedication,
  onDeleteMedication,
}) => {
  const { canManageActivities } = useAuth();

  const [activeFilterTime, setActiveFilterTime] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingMed, setEditingMed] = useState<Medication | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Medication | null>(null);

  // Form state
  const [formName, setFormName] = useState('');
  const [formDosage, setFormDosage] = useState('');
  const [formTimeOfDay, setFormTimeOfDay] = useState<MedicationTimeOfDay>('Morning');
  const [formScheduleTime, setFormScheduleTime] = useState('08:00');
  const [formPurpose, setFormPurpose] = useState('');
  const [formInstructions, setFormInstructions] = useState('');
  const [formDoctor, setFormDoctor] = useState('');
  const [formRemainingCount, setFormRemainingCount] = useState('30');
  const [formRefillThreshold, setFormRefillThreshold] = useState('5');

  // Async & feedback state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [loggingMedId, setLoggingMedId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pageFeedback, setPageFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const normalizedQuery = searchQuery.toLowerCase();
  const filteredMeds = medications.filter((med) => {
    const matchesTime = activeFilterTime === 'All' || med.timeOfDay === activeFilterTime;
    const matchesSearch = med.name.toLowerCase().includes(normalizedQuery) ||
                          med.purpose.toLowerCase().includes(normalizedQuery);
    return matchesTime && matchesSearch;
  });

  const resetForm = () => {
    setFormName('');
    setFormDosage('');
    setFormTimeOfDay('Morning');
    setFormScheduleTime('08:00');
    setFormPurpose('');
    setFormInstructions('');
    setFormDoctor('');
    setFormRemainingCount('30');
    setFormRefillThreshold('5');
    setFormError(null);
    setEditingMed(null);
  };

  const openAddModal = () => {
    resetForm();
    setPageFeedback(null);
    setShowFormModal(true);
  };

  const openEditModal = (med: Medication) => {
    setEditingMed(med);
    setFormName(med.name);
    setFormDosage(med.dosage);
    setFormTimeOfDay(med.timeOfDay);
    setFormScheduleTime(toTimeInputValue(med.scheduleTime));
    setFormPurpose(med.purpose);
    setFormInstructions(med.instructions);
    setFormDoctor(med.prescribingDoctor === 'Primary Care Physician' ? '' : med.prescribingDoctor);
    setFormRemainingCount(String(med.remainingCount));
    setFormRefillThreshold(String(med.refillThreshold ?? 5));
    setFormError(null);
    setPageFeedback(null);
    setShowFormModal(true);
  };

  const closeFormModal = () => {
    if (isSubmitting) return;
    setShowFormModal(false);
    resetForm();
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setFormError(null);
    const trimmedName = formName.trim();
    const trimmedDosage = formDosage.trim();

    if (!trimmedName) {
      setFormError('Please enter the medication name.');
      return;
    }
    if (!trimmedDosage) {
      setFormError('Please enter the dosage (e.g. 5mg Tablet).');
      return;
    }
    if (!normalizeTimeTo24Hour(formScheduleTime)) {
      setFormError('Please select a valid schedule time.');
      return;
    }

    const remainingCount = Number(formRemainingCount);
    const refillThreshold = Number(formRefillThreshold);
    if (!Number.isInteger(remainingCount) || remainingCount < 0) {
      setFormError('Remaining doses must be a whole number of 0 or more.');
      return;
    }
    if (!Number.isInteger(refillThreshold) || refillThreshold < 0) {
      setFormError('Refill alert threshold must be a whole number of 0 or more.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        name: trimmedName,
        dosage: trimmedDosage,
        timeOfDay: formTimeOfDay,
        scheduleTime: formScheduleTime,
        purpose: formPurpose.trim() || 'Daily Health Maintenance',
        instructions: formInstructions.trim() || 'Take with water as directed',
        pillColor: editingMed?.pillColor || 'bg-brand-100 text-brand-700 border-brand-300',
        remainingCount,
        refillThreshold,
        refillNeeded: remainingCount <= refillThreshold,
        prescribingDoctor: formDoctor.trim() || 'Primary Care Physician',
      };

      const result = editingMed
        ? await onUpdateMedication({ ...editingMed, ...payload })
        : await onAddMedication({ ...payload, status: 'pending' });

      if (!result.success) {
        setFormError(result.error || 'Could not save medication. Please try again.');
        return;
      }

      setShowFormModal(false);
      setPageFeedback({
        type: 'success',
        message: editingMed
          ? `${trimmedName} was updated successfully.`
          : `${trimmedName} was saved to your medication schedule.`,
      });
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unexpected error while saving medication.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    setPageFeedback(null);
    try {
      const result = await onDeleteMedication(deleteTarget.id);
      if (!result.success) {
        setPageFeedback({
          type: 'error',
          message: result.error || `Failed to remove ${deleteTarget.name}.`,
        });
      } else {
        setPageFeedback({
          type: 'success',
          message: `${deleteTarget.name} was removed from your active medication schedule.`,
        });
      }
      setDeleteTarget(null);
    } catch (err) {
      setPageFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unexpected error while removing medication.',
      });
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleMarkDoseTaken = async (med: Medication) => {
    if (loggingMedId) return;
    setLoggingMedId(med.id);
    setPageFeedback(null);
    try {
      const result = await onMarkTaken(med.id);
      if (!result.success) {
        setPageFeedback({
          type: 'error',
          message: result.error || `Failed to log dose for ${med.name}.`,
        });
      } else {
        setPageFeedback({
          type: 'success',
          message: `Logged ${med.name} as taken.`,
        });
      }
    } catch (err) {
      setPageFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : `Failed to log dose for ${med.name}.`,
      });
    } finally {
      setLoggingMedId(null);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      
      {/* Top Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Medication Management
          </h1>
          <p className="text-base text-slate-500 font-normal">
            Clear daily prescription schedules, doses, and refill monitoring.
          </p>
        </div>

        {canManageActivities && (
          <Button
            variant="primary"
            size="md"
            icon={<Plus className="w-5 h-5" />}
            onClick={openAddModal}
            className="shadow-sm"
          >
            Add New Medication
          </Button>
        )}
      </div>

      {/* Confirmation / Error Feedback Banner */}
      {pageFeedback && (
        <div
          role={pageFeedback.type === 'error' ? 'alert' : 'status'}
          className={`p-4 rounded-2xl border text-sm font-semibold flex items-center justify-between gap-3 ${
            pageFeedback.type === 'success'
              ? 'bg-sage-50 border-sage-300 text-sage-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {pageFeedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-sage-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            )}
            <span>{pageFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setPageFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row gap-4 items-center justify-between bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
        
        {/* Time of Day Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider px-2 shrink-0">
            Time:
          </span>
          {TIME_FILTER_OPTIONS.map((time) => (
            <button
              key={time}
              onClick={() => setActiveFilterTime(time)}
              className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold transition-all shrink-0 ${
                activeFilterTime === time
                  ? 'bg-brand-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {time}
            </button>
          ))}
        </div>

        {/* Search input */}
        <div className="w-full md:w-72">
          <Input
            placeholder="Search pill name or condition..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            icon={<Search className="w-4 h-4" />}
            className="text-sm py-2"
          />
        </div>

      </div>

      {/* Medication Cards List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filteredMeds.length === 0 ? (
          <div className="col-span-full p-12 text-center bg-white rounded-2xl border border-slate-200">
            <Pill className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-slate-700">
              {medications.length === 0 ? 'No medications added yet' : 'No medications match your search'}
            </h3>
            <p className="text-sm text-slate-500 mt-1">
              {medications.length === 0
                ? 'Click "Add New Medication" to create your first prescription schedule.'
                : 'Try selecting "All" or adjusting the search term.'}
            </p>
          </div>
        ) : (
          filteredMeds.map((med) => {
            const isTaken = med.status === 'taken';
            return (
              <Card
                key={med.id}
                className={`p-6 flex flex-col justify-between transition-all ${
                  isTaken ? 'bg-white border-slate-200' : 'bg-white border-brand-300 shadow-sm'
                }`}
              >
                <div className="space-y-4">
                  
                  {/* Header: Name, Dosage and Status Badge */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3.5">
                      <div className="p-3 rounded-2xl bg-brand-50 text-brand-700 border border-brand-200 shrink-0 mt-0.5">
                        <Pill className="w-7 h-7" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-xl font-bold text-slate-900">{med.name}</h3>
                          <span className="text-xs font-bold px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-700">
                            {med.dosage}
                          </span>
                        </div>
                        <p className="text-sm text-slate-600 font-medium mt-0.5">{med.purpose}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge variant={isTaken ? 'green' : 'amber'} size="md">
                        {isTaken ? 'Taken ✓' : 'Pending'}
                      </Badge>
                    </div>
                  </div>

                  {/* Instructions Callout */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 text-sm text-slate-700 flex items-start gap-2.5">
                    <Info className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" />
                    <span>{med.instructions}</span>
                  </div>

                  {/* Metadata: Schedule & Refill alerts */}
                  <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                    <div className="flex items-center gap-1.5 text-slate-600 font-medium">
                      <Clock className="w-4 h-4 text-brand-600 shrink-0" />
                      <span>{med.timeOfDay} at {med.scheduleTime}</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {med.refillNeeded ? (
                        <span className="text-amber-700 font-bold flex items-center gap-1 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Refill soon ({med.remainingCount} left)</span>
                        </span>
                      ) : (
                        <span className="text-slate-500">
                          {med.remainingCount} doses remaining
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                    <div className="flex items-center gap-1.5">
                      <Stethoscope className="w-3.5 h-3.5" />
                      <span>Prescribed by {med.prescribingDoctor}</span>
                    </div>
                    {canManageActivities && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(med)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-slate-600 hover:text-brand-700 hover:bg-brand-50 font-semibold transition-colors"
                          aria-label={`Edit ${med.name}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(med)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-slate-600 hover:text-red-700 hover:bg-red-50 font-semibold transition-colors"
                          aria-label={`Delete ${med.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>

                </div>

                {/* Bottom Action Button */}
                <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                  {isTaken ? (
                    <div className="w-full flex items-center justify-center gap-2 py-2.5 bg-sage-50 text-sage-800 rounded-xl border border-sage-200 font-bold text-sm">
                      <CheckCircle2 className="w-4 h-4 text-sage-600" />
                      <span>Dose Confirmed for Today</span>
                    </div>
                  ) : canManageActivities ? (
                    <Button
                      variant="primary"
                      size="md"
                      fullWidth
                      disabled={loggingMedId === med.id}
                      icon={<CheckCircle2 className="w-5 h-5" />}
                      onClick={() => void handleMarkDoseTaken(med)}
                      className="bg-brand-600 hover:bg-brand-700 font-bold"
                    >
                      {loggingMedId === med.id ? 'Saving Dose...' : 'Confirm I Took This Pill'}
                    </Button>
                  ) : (
                    <div className="w-full text-center py-2 text-xs font-semibold text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                      Read-only access • Doses are logged by the owner or caretaker
                    </div>
                  )}
                </div>

              </Card>
            );
          })
        )}
      </div>

      {/* Add / Edit Medication Accessible Modal */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-5 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-brand-100 text-brand-700">
                  <Pill className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-900">
                    {editingMed ? 'Edit Medication' : 'Add New Medication'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {editingMed ? 'Update prescription details and daily schedule' : 'Add a prescription to daily schedules'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeFormModal}
                disabled={isSubmitting}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <Input
                label="Medication Name"
                placeholder="e.g. Amlodipine"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                required
              />

              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Dosage"
                  placeholder="e.g. 5mg Tablet"
                  value={formDosage}
                  onChange={(e) => setFormDosage(e.target.value)}
                  required
                />

                <div>
                  <label className="block text-base font-semibold text-slate-800 mb-2">
                    Time of Day
                  </label>
                  <select
                    value={formTimeOfDay}
                    onChange={(e) => setFormTimeOfDay(e.target.value as MedicationTimeOfDay)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 text-base min-h-[50px] focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  >
                    <option value="Morning">Morning</option>
                    <option value="Afternoon">Afternoon</option>
                    <option value="Evening">Evening</option>
                    <option value="Bedtime">Bedtime</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Schedule Time"
                  type="time"
                  value={formScheduleTime}
                  onChange={(e) => setFormScheduleTime(e.target.value)}
                  required
                />

                <Input
                  label="Health Purpose"
                  placeholder="e.g. Blood pressure"
                  value={formPurpose}
                  onChange={(e) => setFormPurpose(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Remaining Doses"
                  type="number"
                  min={0}
                  step={1}
                  value={formRemainingCount}
                  onChange={(e) => setFormRemainingCount(e.target.value)}
                />

                <Input
                  label="Refill Alert At"
                  type="number"
                  min={0}
                  step={1}
                  value={formRefillThreshold}
                  onChange={(e) => setFormRefillThreshold(e.target.value)}
                />
              </div>

              <Input
                label="Specific Instructions"
                placeholder="e.g. Take with food or full glass of water"
                value={formInstructions}
                onChange={(e) => setFormInstructions(e.target.value)}
              />

              <Input
                label="Prescribing Doctor"
                placeholder="e.g. Dr. Sarah Mitchell"
                value={formDoctor}
                onChange={(e) => setFormDoctor(e.target.value)}
              />

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSubmitting}
                  onClick={closeFormModal}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={isSubmitting}
                  className="font-bold"
                >
                  {isSubmitting
                    ? 'Saving...'
                    : editingMed
                    ? 'Save Changes'
                    : 'Save Medication'}
                </Button>
              </div>
            </form>

          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-5">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-red-100 text-red-600 shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Remove Medication?</h3>
                <p className="text-sm text-slate-600 mt-1">
                  Are you sure you want to remove <strong>{deleteTarget.name}</strong> ({deleteTarget.dosage}) from your active medication list? Past dose logs will be preserved.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
                className="bg-red-600 hover:bg-red-700 font-bold"
              >
                {isDeleting ? 'Removing...' : 'Remove Medication'}
              </Button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
