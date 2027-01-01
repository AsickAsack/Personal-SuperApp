FROM --platform=$BUILDPLATFORM mcr.microsoft.com/dotnet/sdk:10.0-noble AS build
WORKDIR /src
COPY SyncServer.csproj .
RUN dotnet restore
COPY *.cs ./
RUN dotnet publish --no-restore -o /app && mkdir /data

# 셸도 패키지 관리자도 없는 작은 이미지. 관리자(root)가 아닌 app 계정으로 돈다.
FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled
WORKDIR /app
COPY --from=build /app .
COPY --from=build --chown=app:app /data /data
ENV HOST=0.0.0.0 PORT=8080 DATA_DIR=/data ASPNETCORE_HTTP_PORTS=
USER app
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD ["dotnet", "SyncServer.dll", "healthcheck"]
ENTRYPOINT ["dotnet", "SyncServer.dll"]
