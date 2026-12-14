FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /src

COPY ["backend/TuitionWalaTopper.Api/TuitionWalaTopper.Api.csproj", "backend/TuitionWalaTopper.Api/"]
RUN dotnet restore "backend/TuitionWalaTopper.Api/TuitionWalaTopper.Api.csproj"

COPY . .
WORKDIR "/src/backend/TuitionWalaTopper.Api"
RUN dotnet publish "TuitionWalaTopper.Api.csproj" -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS final
WORKDIR /app
COPY --from=build /app/publish .

ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080

ENTRYPOINT ["dotnet", "TuitionWalaTopper.Api.dll"]
