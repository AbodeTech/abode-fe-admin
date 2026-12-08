"use client";

import { useState } from "react";
import { format } from "date-fns";
import {
  Plus,
  Calendar,
  Clock,
  Hash,
  DollarSign,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  CheckCircle2,
  XCircle,
  CalendarClock,
  User,
  MapPin,
  Landmark,
  FileText,
  Sigma,
  CalendarIcon,
  Wallet,
  Search,
} from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { useHasPermission } from "@/hooks/use-admin-permission";

import { useUserDetailAssets } from "../../hooks/use-user-detail";
import { CreateUserPlanModal, type AdminPlanType } from "../modals/CreateUserPlanModal";
import { UserAssetActions } from "./UserAssetActions";

interface UserAssetsListProps {
  userId: string;
  userEmail?: string;
  readOnly?: boolean;
}

const formatDateWord = (date: Date | string) => {
  try {
    return format(new Date(date), "dd MMM yyyy");
  } catch {
    return "N/A";
  }
};

const formatCurrency = (amount: number) => {
  return amount.toLocaleString("en-NG", { style: "currency", currency: "NGN" });
};

export function UserAssetsList({ userId, userEmail, readOnly = false }: UserAssetsListProps) {
  const [createType, setCreateType] = useState<AdminPlanType | null>(null);
  const canCreatePlan = useHasPermission("create_user_plan");
  const canCreateDeveloperPlot = useHasPermission("create_developer_plot");

  const [search, setSearch] = useState("");

  const { data: assets, isLoading } = useUserDetailAssets(userId);

  // Search by the name on the asset question — the "Legally Owned By" on each card. Every
  // plan is already loaded, so this filters in place across all the sections.
  const term = search.trim().toLowerCase();
  const visibleAssets = term
    ? (assets ?? []).filter((asset) =>
        (asset.asset_questions ?? []).some((q) =>
          [q.name_on_document, q.name_of_property].some((name) => name?.toLowerCase().includes(term))
        )
      )
    : (assets ?? []);

  // Closed and cancelled plans sink to the bottom of each section, so the live ones come first.
  const ordered = [...visibleAssets].sort(
    (a, b) => Number(isEndedPlan(a.status)) - Number(isEndedPlan(b.status))
  );
  // A relocation note names the other plan by its asset id, found among this user's plans.
  const uniqueIdOf = (planId?: string | null) =>
    planId ? (assets ?? []).find((a) => a._id === planId)?.payment_details?.unique_asset_id || null : null;

  const flexAssets = ordered.filter((asset) => asset.payment_details?.asset_type === "flex");
  const fullOwnershipAssets = ordered.filter((asset) => asset.payment_details?.asset_type === "full-ownership");
  const commercialAssets = ordered.filter((asset) => asset.payment_details?.asset_type === "commercial");
  const otherAssets = ordered.filter((asset) => {
    const type = asset.payment_details?.asset_type;
    return type !== "flex" && type !== "full-ownership" && type !== "commercial";
  });

  const getDaysUntilNextPayment = (nextPaymentDate: Date | string): number => {
    const today = new Date();
    const nextDate = new Date(nextPaymentDate);
    const diffTime = nextDate.getTime() - today.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  const getRelativeDateText = (date: Date | string): string => {
    const daysUntil = getDaysUntilNextPayment(date);
    if (daysUntil < 0) return `Overdue by ${Math.abs(daysUntil)} days`;
    if (daysUntil === 0) return "Due today";
    if (daysUntil === 1) return "Due tomorrow";
    if (daysUntil < 7) return `Due in ${daysUntil} days`;
    if (daysUntil < 30) return `Due in ${Math.floor(daysUntil / 7)} weeks`;
    return formatDateWord(date);
  };

  const isPaymentUrgent = (nextPaymentDate: Date | string, balance: number): boolean => {
    if (balance <= 0) return false;
    const days = getDaysUntilNextPayment(nextPaymentDate);
    return days <= 7 && days >= 0;
  };

  const isPaymentOverdue = (nextPaymentDate: Date | string, balance: number): boolean => {
    if (balance <= 0) return false;
    return getDaysUntilNextPayment(nextPaymentDate) < 0;
  };

  // Full ownership and commercial plans share this card: land plus a document plan.
  const renderLandAndDocumentAsset = (asset: NonNullable<typeof assets>[number]) => {
    const pd = asset.payment_details!;
    const doc = asset.document_plan;
    const question = asset.asset_questions?.find((q) => q.unique_asset_id === pd.unique_asset_id);

    const landPrice = pd.fullownerhsip_landprice || 0;
    const documentPrice = doc?.asset_price || 0;
    const amountPaid = pd.amount_paid || 0;
    const balance = pd.balance || 0;
    const documentAmountPaid = doc?.amount_paid || 0;
    const documentBalance = doc?.balance || 0;
    const totalPrice = landPrice + documentPrice;

    const landProgress = landPrice > 0 ? (amountPaid / landPrice) * 100 : 0;
    const documentProgress = documentPrice > 0 ? (documentAmountPaid / documentPrice) * 100 : 0;
    const ended = isEndedPlan(asset.status);
    const isLandPaymentOverdue = !ended && isPaymentOverdue(pd.next_date_of_payment, balance);
    const monthsCovered = pd.month_subscription - pd.month_remaining;
    const monthlyPayment = pd.month_subscription > 0 ? landPrice / pd.month_subscription : null;

    return (
      <Card
        key={asset._id}
        className={`overflow-hidden py-0 ${pd.is_suspended ? "border-red-400" : ""} ${ended ? "opacity-70" : ""}`}
      >
        <div className="flex flex-row! items-start justify-between gap-4 bg-gray-50 border-b p-4">
          <div>
            <h3 className="text-xl font-semibold">{asset.asset_name}</h3>
            <p className="text-sm text-muted-foreground flex items-center gap-2 mt-1">
              <User className="h-4 w-4" /> Legally Owned By:{" "}
              <span className="font-medium">
                {question?.name_on_document || question?.name_of_property || "N/A"}
              </span>
            </p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground flex items-center gap-2 mt-3">
              <MapPin className="h-4 w-4" /> Owner&apos;s Address :{" "}
              <span className="font-medium">{question?.address || "No Address"}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <PlanStatusBadge status={asset.status} />
            {!readOnly && <UserAssetActions userId={userId} asset={asset} email={userEmail} />}
          </div>
        </div>
        <RelocationNote asset={asset} uniqueIdOf={uniqueIdOf} />

        <CardContent className="p-0">
          <div className="bg-white p-4 grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div className="flex items-center gap-2">
              <CalendarIcon className="h-5 w-5 text-muted-foreground" />
              <div>
                <p className="text-muted-foreground">Start Date</p>
                <p className="font-semibold">{formatDateWord(pd.start_date)}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-muted-foreground" />
              <div>
                <p className="text-muted-foreground">Size</p>
                <p className="font-semibold">{pd.size || asset.asset_size || "N/A"}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Hash className="h-5 w-5 text-muted-foreground" />
              <div>
                <p className="text-muted-foreground">Units</p>
                <p className="font-semibold">{pd.no_of_units}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <CalendarIcon className="h-5 w-5 text-muted-foreground" />
              <div>
                <p className="text-muted-foreground">Subscription</p>
                <p className="font-semibold">{pd.month_subscription} months</p>
              </div>
            </div>
          </div>

          <div className="bg-white p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div className="flex items-center gap-2">
              <Sigma className="h-5 w-5 text-muted-foreground" />
              <div>
                <p className="text-muted-foreground">Total Price</p>
                <p className="font-semibold">{formatCurrency(totalPrice)}</p>
              </div>
            </div>
          </div>

          <Separator />

          <div className="grid md:grid-cols-2">
            <div className="p-4 space-y-4 bg-green-50/40">
              <h3 className="font-semibold text-lg flex items-center gap-2">
                <Landmark className="h-5 w-5 text-green-600" /> Land Payment
              </h3>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-white/70 p-2 rounded-md">
                  <p className="text-xs text-muted-foreground">Land Price</p>
                  <p className="font-bold text-green-700">{formatCurrency(landPrice)}</p>
                </div>
                <div className="bg-white/70 p-2 rounded-md">
                  <p className="text-xs text-muted-foreground">Amount Paid</p>
                  <p className="font-bold text-green-700">{formatCurrency(amountPaid)}</p>
                </div>
                <div className="bg-white/70 p-2 rounded-md">
                  <p className="text-xs text-muted-foreground">Balance</p>
                  <p className="font-bold text-green-700">{formatCurrency(balance)}</p>
                </div>
              </div>
              <div>
                <Progress value={landProgress} className="h-2" />
                <p className="text-xs text-right mt-1">{landProgress.toFixed(1)}% Complete</p>
              </div>
              <div className="text-sm space-y-2">
                <div className="flex justify-between">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <CalendarIcon className="h-4 w-4" /> Next Payment
                  </span>
                  <span className={`font-medium ${isLandPaymentOverdue ? "text-red-600" : ""}`}>
                    {ended ? "None — plan closed" : formatDateWord(pd.next_date_of_payment)}
                  </span>
                </div>
                {isLandPaymentOverdue && (
                  <Badge variant="destructive" className="w-full justify-center">
                    <AlertTriangle className="h-4 w-4 mr-2" /> Payment Overdue
                  </Badge>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <Clock className="h-4 w-4" /> Months Covered
                  </span>
                  <span className="font-medium">
                    {monthsCovered} / {pd.month_subscription}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <Wallet className="h-4 w-4" /> Monthly Payment
                  </span>
                  <span className="font-medium">{monthlyPayment ? formatCurrency(monthlyPayment) : "N/A"}</span>
                </div>
              </div>
            </div>

            <div className="p-4 space-y-4 bg-blue-50/40">
              <h3 className="font-semibold text-lg flex items-center gap-2">
                <FileText className="h-5 w-5 text-blue-600" /> Document Payment
              </h3>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-white/70 p-2 rounded-md">
                  <p className="text-xs text-muted-foreground">Doc Price</p>
                  <p className="font-bold text-blue-700">{formatCurrency(documentPrice)}</p>
                </div>
                <div className="bg-white/70 p-2 rounded-md">
                  <p className="text-xs text-muted-foreground">Amount Paid</p>
                  <p className="font-bold text-blue-700">{formatCurrency(documentAmountPaid)}</p>
                </div>
                <div className="bg-white/70 p-2 rounded-md">
                  <p className="text-xs text-muted-foreground">Balance</p>
                  <p className="font-bold text-blue-700">{formatCurrency(documentBalance)}</p>
                </div>
              </div>
              <div>
                <Progress value={documentProgress} className="h-2 bg-blue-200" />
                <p className="text-xs text-right mt-1">{documentProgress.toFixed(1)}% Complete</p>
              </div>
              {documentBalance === 0 && (
                <Badge className="w-full justify-center bg-blue-100 text-blue-800 hover:bg-blue-200">
                  Documentation Fully Paid
                </Badge>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  };

  if (isLoading) {
    return (
      <div className="space-y-6 mt-6">
        <Skeleton className="h-[200px] w-full" />
        <Skeleton className="h-[200px] w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 mt-6">
      {!readOnly && createType && (
        <CreateUserPlanModal
          userId={userId}
          type={createType}
          open
          onOpenChange={(open) => !open && setCreateType(null)}
        />
      )}

      {/*
        Was a whole card wrapping four near-identical "+ <type>" buttons. The
        plan type is a choice within one action, not four separate actions, so
        it belongs in the menu rather than spread across a row.
      */}
      {!readOnly && (canCreatePlan || canCreateDeveloperPlot) && (
        <div className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button className="w-full sm:w-auto">
                <Plus className="mr-2 h-4 w-4" />
                Create payment plan
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[200px]">
              {canCreatePlan && (
                <>
                  <DropdownMenuItem onSelect={() => setCreateType("flex")}>Flex</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setCreateType("full-ownership")}>
                    Full ownership
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setCreateType("commercial")}>
                    Commercial
                  </DropdownMenuItem>
                </>
              )}
              {canCreateDeveloperPlot && (
                <DropdownMenuItem onSelect={() => setCreateType("developer-plot")}>
                  Developer plot
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      {(assets?.length ?? 0) > 0 && (
        <div className="space-y-1">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search assets by owner name (asset question)"
              className="pl-9"
              aria-label="Search assets by owner name"
            />
          </div>
          {term && (
            <p className="text-sm text-muted-foreground">
              {visibleAssets.length === 0
                ? "No assets match that name."
                : `${visibleAssets.length} of ${assets?.length ?? 0} assets match.`}
            </p>
          )}
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-2xl font-bold">User Flex Assets</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4">
            {flexAssets.length === 0 && (
              <Card>
                <CardContent className="py-8 text-center text-muted-foreground">No flex assets found.</CardContent>
              </Card>
            )}

            {flexAssets.map((asset) => {
              const pd = asset.payment_details!;
              const question = asset.asset_questions?.find((q) => q.unique_asset_id === pd.unique_asset_id);
              const paymentProgress = pd.asset_price > 0 ? Math.round((pd.amount_paid / pd.asset_price) * 100) : 0;
              const ended = isEndedPlan(asset.status);
              const isUrgent = !ended && isPaymentUrgent(pd.next_date_of_payment, pd.balance);
              const isOverdue = !ended && isPaymentOverdue(pd.next_date_of_payment, pd.balance);

              return (
                <Card
                  key={asset._id}
                  className={`py-0 ${pd.is_suspended ? "opacity-75 border-red-200" : ""} ${ended ? "opacity-70" : ""}`}
                >
                  <CardContent className="p-4">
                    <div className="flex justify-between items-center mb-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-lg font-bold">{asset.asset_name}</h3>
                        <PlanStatusBadge status={asset.status} showActive />
                        <Badge variant="outline">{pd.size}</Badge>
                        <Badge variant="outline" className="bg-blue-50 text-blue-700">
                          <Calendar className="h-3 w-3 mr-1" /> Started: {formatDateWord(pd.start_date)}
                        </Badge>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                        {isOverdue && (
                          <Badge variant="destructive">
                            <AlertTriangle className="h-3 w-3 mr-1" /> Payment Overdue
                          </Badge>
                        )}
                        {isUrgent && !isOverdue && (
                          <Badge variant="outline" className="bg-amber-100 text-amber-800">
                            <AlertTriangle className="h-3 w-3 mr-1" /> Payment Due Soon
                          </Badge>
                        )}
                        {!readOnly && <UserAssetActions userId={userId} asset={asset} email={userEmail} />}
                      </div>
                    </div>

                    <RelocationNote asset={asset} uniqueIdOf={uniqueIdOf} className="mb-4 rounded-md" />

                    <div className="mb-4 p-3 bg-gray-50 rounded-md">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <User className="h-4 w-4" /> Legally Owned By:{" "}
                          <span className="font-medium text-foreground">
                            {question?.name_on_document || question?.name_of_property || "N/A"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <MapPin className="h-4 w-4" /> Owner&apos;s Address:{" "}
                          <span className="font-medium text-foreground">{question?.address || "No address"}</span>
                        </div>
                      </div>
                    </div>

                    <div className="mb-4">
                      <h4 className="text-sm font-medium text-muted-foreground mb-2">Financial Information</h4>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="bg-muted/20 p-3 rounded-md">
                          <p className="text-sm font-medium text-muted-foreground">Price</p>
                          <p className="text-lg font-semibold flex items-center">
                            <DollarSign className="mr-1 h-4 w-4 text-muted-foreground" />
                            {formatCurrency(pd.asset_price)}
                          </p>
                        </div>
                        <div className={`p-3 rounded-md ${pd.balance > 0 ? "bg-muted/20" : "bg-green-50"}`}>
                          <p className="text-sm font-medium text-muted-foreground">Balance</p>
                          <p className="text-lg font-semibold flex items-center">
                            {pd.balance > 0 ? (
                              <TrendingDown className="mr-1 h-4 w-4 text-red-500" />
                            ) : (
                              <CheckCircle2 className="mr-1 h-4 w-4 text-green-500" />
                            )}
                            {formatCurrency(pd.balance)}
                          </p>
                        </div>
                        <div className="bg-muted/20 p-3 rounded-md">
                          <p className="text-sm font-medium text-muted-foreground">Amount Paid</p>
                          <p className="text-lg font-semibold flex items-center">
                            <TrendingUp className="mr-1 h-4 w-4 text-green-500" />
                            {formatCurrency(pd.amount_paid)}
                          </p>
                        </div>
                      </div>
                      <div className="mt-3">
                        <div className="flex justify-between text-xs mb-1">
                          <span>Payment Progress</span>
                          <span className="font-medium">{paymentProgress}%</span>
                        </div>
                        <Progress value={paymentProgress} className="h-2" />
                      </div>
                    </div>

                    <Separator className="my-4" />

                    <div className="mb-4">
                      <h4 className="text-sm font-medium text-muted-foreground mb-2">Timeline</h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="bg-muted/20 p-3 rounded-md">
                          <p className="text-sm font-medium text-muted-foreground">Start Date</p>
                          <p className="text-base font-semibold flex items-center">
                            <Calendar className="mr-2 h-4 w-4 text-muted-foreground" />
                            {formatDateWord(pd.start_date)}
                          </p>
                        </div>
                        <div
                          className={`p-3 rounded-md ${isUrgent ? "bg-amber-50" : isOverdue ? "bg-red-50" : "bg-muted/20"}`}
                        >
                          <p className="text-sm font-medium text-muted-foreground">Next Payment</p>
                          <p className="text-base font-semibold flex items-center">
                            <CalendarClock
                              className={`mr-2 h-4 w-4 ${
                                isOverdue ? "text-red-500" : isUrgent ? "text-amber-500" : "text-muted-foreground"
                              }`}
                            />
                            {ended ? "None — plan closed" : formatDateWord(pd.next_date_of_payment)}
                          </p>
                          <p
                            hidden={ended}
                            className={`text-xs mt-1 ${
                              isOverdue
                                ? "text-red-500 font-medium"
                                : isUrgent
                                  ? "text-amber-500 font-medium"
                                  : "text-muted-foreground"
                            }`}
                          >
                            {getRelativeDateText(pd.next_date_of_payment)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <Separator className="my-4" />

                    <div className="mb-2">
                      <h4 className="text-sm font-medium text-muted-foreground mb-2">Subscription Details</h4>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="bg-muted/20 p-3 rounded-md">
                          <p className="text-sm font-medium text-muted-foreground">Subscription Period</p>
                          <p className="text-base font-semibold flex items-center">
                            <Calendar className="mr-2 h-4 w-4 text-muted-foreground" />
                            {pd.month_subscription} months
                          </p>
                        </div>
                        <div className="bg-muted/20 p-3 rounded-md">
                          <p className="text-sm font-medium text-muted-foreground">Months Remaining</p>
                          <p className="text-base font-semibold flex items-center">
                            <Clock className="mr-2 h-4 w-4 text-muted-foreground" />
                            {pd.month_remaining} months
                          </p>
                        </div>
                        <div className="bg-muted/20 p-3 rounded-md">
                          <p className="text-sm font-medium text-muted-foreground">Number of Units</p>
                          <p className="text-base font-semibold flex items-center">
                            <Hash className="mr-2 h-4 w-4 text-muted-foreground" />
                            {pd.no_of_units}
                          </p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="w-full">
        <CardHeader className="pb-2">
          <CardTitle className="text-2xl font-bold">User Full Ownership Assets</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            {fullOwnershipAssets.length === 0 && (
              <Card>
                <CardContent className="py-8 text-center text-muted-foreground">No full ownership assets found.</CardContent>
              </Card>
            )}
            {fullOwnershipAssets.map(renderLandAndDocumentAsset)}
          </div>
        </CardContent>
      </Card>

      {commercialAssets.length > 0 && (
        <Card className="w-full">
          <CardHeader className="pb-2">
            <CardTitle className="text-2xl font-bold">User Commercial Assets</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">{commercialAssets.map(renderLandAndDocumentAsset)}</div>
          </CardContent>
        </Card>
      )}

      {otherAssets.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl font-bold">Other assets</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            {otherAssets.map((asset) => {
              const pd = asset.payment_details!;
              return (
                <Card key={asset._id} className={isEndedPlan(asset.status) ? "opacity-70" : ""}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <h3 className="flex items-center gap-2 font-bold">
                        {asset.asset_name || "Untitled"} <PlanStatusBadge status={asset.status} />
                      </h3>
                      <p className="text-sm text-muted-foreground">{pd.asset_type.replace(/_/g, " ")}</p>
                    </div>
                    <p className="text-sm">
                      {formatCurrency(pd.amount_paid)} paid · {formatCurrency(pd.balance)} outstanding
                    </p>
                    {!readOnly && <UserAssetActions userId={userId} asset={asset} email={userEmail} />}
                  </CardContent>
                </Card>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/** Closed (incl. moved by close-and-relocate) and cancelled plans take no more payments. */
function isEndedPlan(status?: string) {
  return status === "closed" || status === "cancelled";
}

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  closed: { label: "Closed", className: "bg-slate-200 text-slate-800" },
  cancelled: { label: "Cancelled", className: "bg-slate-200 text-slate-800" },
  completed: { label: "Completed", className: "bg-green-100 text-green-800" },
  suspended: { label: "Suspended", className: "bg-red-100 text-red-800" },
  overdue: { label: "Overdue", className: "bg-amber-100 text-amber-800" },
};

/**
 * The plan's own status. Until this existed only "Suspended" was ever shown, so a closed or
 * relocated plan looked exactly like a live one. `showActive` keeps the flex card's "Active" chip.
 */
function PlanStatusBadge({ status, showActive = false }: { status?: string; showActive?: boolean }) {
  const known = status ? STATUS_BADGE[status] : undefined;
  if (known) {
    return (
      <Badge variant="outline" className={known.className}>
        {status === "suspended" ? <XCircle className="h-3 w-3 mr-1" /> : null}
        {known.label}
      </Badge>
    );
  }
  if (!showActive) return null;
  return (
    <Badge variant="outline">
      <CheckCircle2 className="h-3 w-3 mr-1" /> Active
    </Badge>
  );
}

/** "Closed — moved to …" on the old plan of a close-and-relocate, "Moved from …" on the new one. */
function RelocationNote({
  asset,
  uniqueIdOf,
  className = "",
}: {
  asset: { status?: string; relocated_to_plan_id?: string | null; relocated_from_plan_id?: string | null; closed_at?: string | null; closure_reason?: string | null };
  uniqueIdOf: (planId?: string | null) => string | null;
  className?: string;
}) {
  if (asset.relocated_to_plan_id) {
    const target = uniqueIdOf(asset.relocated_to_plan_id);
    return (
      <div className={`border-b bg-slate-100 px-4 py-2 text-sm text-slate-700 ${className}`}>
        Closed{asset.closed_at ? ` on ${formatDateWord(asset.closed_at)}` : ""} and moved to{" "}
        <span className="font-medium">{target ?? "a new plan"}</span>. Its money now sits on that plan.
        {asset.closure_reason ? <span className="block text-xs text-slate-500">Reason: {asset.closure_reason}</span> : null}
      </div>
    );
  }
  if (asset.relocated_from_plan_id) {
    const source = uniqueIdOf(asset.relocated_from_plan_id);
    return (
      <div className={`border-b bg-blue-50 px-4 py-2 text-sm text-blue-800 ${className}`}>
        Moved from <span className="font-medium">{source ?? "an earlier plan"}</span> by close and relocate.
      </div>
    );
  }
  return null;
}
